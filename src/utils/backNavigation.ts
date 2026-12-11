import { useEffect, useRef } from "react";

interface BackEntry {
  id: number;
  priority: number;
  order: number;
  handler: () => void;
}

let nextId = 1;
let nextOrder = 1;
const entries = new Map<number, BackEntry>();

let lastRootBackAt = 0;
let rootToastListener: ((visible: boolean) => void) | null = null;
let rootToastTimer: ReturnType<typeof setTimeout> | null = null;

export function subscribeRootBackToast(
  listener: (visible: boolean) => void
): () => void {
  rootToastListener = listener;
  return () => {
    if (rootToastListener === listener) {
      rootToastListener = null;
    }
  };
}

function exitNativeApp(): void {
  const cap = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          SurBack?: { exitApp?: () => Promise<void> };
          App?: { exitApp?: () => Promise<void> };
        };
      };
    }
  ).Capacitor;

  if (cap?.Plugins?.SurBack?.exitApp) {
    cap.Plugins.SurBack.exitApp().catch(() => {});
    return;
  }
  if (cap?.Plugins?.App?.exitApp) {
    cap.Plugins.App.exitApp().catch(() => {});
    return;
  }
  if (typeof window !== "undefined" && window.history.length > 1) {
    window.history.back();
  }
}

export function setNativeSecureScreen(secure: boolean): void {
  if (typeof window === "undefined") return;
  const cap = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          SurBack?: {
            setSecureScreen?: (opts: { secure: boolean }) => Promise<void>;
          };
        };
      };
    }
  ).Capacitor;

  if (cap?.Plugins?.SurBack?.setSecureScreen) {
    cap.Plugins.SurBack.setSecureScreen({ secure }).catch(() => {});
  }
}

function clearRootToast(): void {
  lastRootBackAt = 0;
  if (rootToastTimer) {
    clearTimeout(rootToastTimer);
    rootToastTimer = null;
  }
  rootToastListener?.(false);
}

export function triggerBackNavigation(): void {
  if (entries.size > 0) {
    let top: BackEntry | null = null;
    for (const entry of entries.values()) {
      if (
        !top ||
        entry.priority > top.priority ||
        (entry.priority === top.priority && entry.order > top.order)
      ) {
        top = entry;
      }
    }
    if (top) {
      clearRootToast();
      top.handler();
      return;
    }
  }

  // Root screen: 1st back shows exit prompt, 2nd back within 2s exits the app
  const now = Date.now();
  if (lastRootBackAt > 0 && now - lastRootBackAt < 2000) {
    clearRootToast();
    exitNativeApp();
    return;
  }

  lastRootBackAt = now;
  rootToastListener?.(true);
  if (rootToastTimer) {
    clearTimeout(rootToastTimer);
  }
  rootToastTimer = setTimeout(() => {
    clearRootToast();
  }, 2000);
}

let listenerAttached = false;
export function ensureGlobalBackListener(): void {
  if (listenerAttached || typeof window === "undefined") return;
  listenerAttached = true;

  window.addEventListener("surAndroidBack", () => {
    triggerBackNavigation();
  });
}

export function useBackHandler(
  enabled: boolean,
  onBack: () => void,
  priority = 20
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    ensureGlobalBackListener();
    if (!enabled) return;

    const id = nextId++;
    const order = nextOrder++;
    entries.set(id, {
      id,
      priority,
      order,
      handler: () => onBackRef.current(),
    });

    return () => {
      entries.delete(id);
    };
  }, [enabled, priority]);
}
