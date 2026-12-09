import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff, Volume2, Wifi } from "lucide-react";
import { Avatar } from "./Avatar";
import { TRANSLATIONS } from "../i18n/translations";
import { useBackHandler } from "../utils/backNavigation";
import { CALL_RING_TIMEOUT_SEC, startCallRingback } from "../utils/sound";
import type { CallRingtoneId, LanguageCode, User } from "../types/chat";

interface VoiceCallModalProps {
  peer: User | null;
  callType?: "audio" | "video";
  language: LanguageCode;
  lowDataMode: boolean;
  callSoundEnabled?: boolean;
  callRingtone?: CallRingtoneId;
  vibrationEnabled?: boolean;
  onClose: (endedAsMissed?: boolean) => void;
}

export function VoiceCallModal({
  peer,
  callType = "audio",
  language,
  lowDataMode,
  callSoundEnabled = true,
  callRingtone = "sur_chime",
  vibrationEnabled = true,
  onClose,
}: VoiceCallModalProps) {
  const t = TRANSLATIONS[language];
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!peer) {
      setElapsed(0);
      setCameraOff(false);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      return;
    }

    const timer = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    let active = true;
    if (callType === "video" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((stream) => {
          if (!active) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        })
        .catch(() => {
          // Graceful fallback to avatar view when camera unavailable
        });
    }

    return () => {
      active = false;
      clearInterval(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, [peer, callType]);

  // Play configured SUR ringtone & vibration with international pauses for up to 30 seconds
  useEffect(() => {
    if (!peer || elapsed >= CALL_RING_TIMEOUT_SEC) return;
    if (!callSoundEnabled && !vibrationEnabled) return;
    return startCallRingback(callRingtone, callSoundEnabled, vibrationEnabled);
  }, [peer, elapsed >= CALL_RING_TIMEOUT_SEC, callRingtone, callSoundEnabled, vibrationEnabled]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Automatically end unanswered call after 30 seconds (international standard)
  useEffect(() => {
    if (!peer || elapsed < CALL_RING_TIMEOUT_SEC) return;
    onCloseRef.current(true);
  }, [peer, elapsed]);

  useBackHandler(Boolean(peer), () => onClose(true), 70);

  if (!peer) return null;

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  const formatted = `${mins}:${secs < 10 ? "0" : ""}${secs}`;

  const handleEndCall = () => {
    onClose(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[linear-gradient(180deg,#1268C4_0%,#167BE0_52%,#167BE0_100%)] text-white flex flex-col items-center justify-between px-6 py-10 pt-safe pb-safe overflow-hidden">
      {/* Live Self-Camera Backdrop for Video Calls */}
      {callType === "video" && !cameraOff && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
      )}

      <div className="relative z-10 text-center space-y-2 pt-4">
        <p className="text-xs font-medium text-blue-100 inline-flex items-center gap-1.5 bg-black/15 px-3 py-1 rounded-full">
          <Wifi className="w-3.5 h-3.5" />
          <span>
            {callType === "video"
              ? t.callModal.videoCalling
              : lowDataMode
                ? t.callModal.lowBandwidthAudio
                : t.callModal.calling}
          </span>
        </p>
        <p className="text-sm font-medium text-blue-100 tabular-nums" dir="ltr">
          {peer.phone}
        </p>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-4 text-center">
        <div className="p-1.5 rounded-full bg-white/15">
          <Avatar name={peer.name} src={peer.avatar} size="xl" />
        </div>
        <div>
          <h2 className="font-display font-bold text-2xl text-white">
            {peer.name}
          </h2>
          <p className="text-sm text-blue-100 mt-1 tabular-nums">
            {callType === "video"
              ? t.callModal.videoCalling
              : t.callModal.calling}{" "}
            · {formatted}
          </p>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-sm flex items-center justify-around pb-4">
        <button
          type="button"
          onClick={() => setMuted((v) => !v)}
          className={`flex flex-col items-center gap-1.5 min-w-[58px] ${
            muted ? "text-white" : "text-blue-100"
          }`}
        >
          <span
            className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
              muted ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"
            }`}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </span>
          <span className="text-xs font-medium">{t.callModal.mute}</span>
        </button>

        {callType === "video" && (
          <button
            type="button"
            onClick={() => setCameraOff((v) => !v)}
            className={`flex flex-col items-center gap-1.5 min-w-[58px] ${
              cameraOff ? "text-white" : "text-blue-100"
            }`}
          >
            <span
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
                cameraOff ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"
              }`}
            >
              {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </span>
            <span className="text-xs font-medium">{t.callModal.camera}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleEndCall}
          className="flex flex-col items-center gap-1.5 min-w-[58px]"
        >
          <span className="w-15 h-15 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg transition-colors">
            <PhoneOff className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-white">{t.callModal.endCall}</span>
        </button>

        <button
          type="button"
          onClick={() => setSpeaker((v) => !v)}
          className={`flex flex-col items-center gap-1.5 min-w-[58px] ${
            speaker ? "text-white" : "text-blue-100"
          }`}
        >
          <span
            className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
              speaker ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"
            }`}
          >
            <Volume2 className="w-5 h-5" />
          </span>
          <span className="text-xs font-medium">{t.callModal.speaker}</span>
        </button>
      </div>
    </div>
  );
}
