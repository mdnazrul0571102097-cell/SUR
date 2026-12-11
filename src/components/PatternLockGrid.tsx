import { useCallback, useRef, useState } from "react";

interface PatternLockGridProps {
  nodes: number[];
  onNodesChange: (nodes: number[]) => void;
  onComplete?: (nodes: number[]) => void;
  error?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

const NODE_COORDS: Array<{ x: number; y: number }> = [
  { x: 18, y: 18 },
  { x: 50, y: 18 },
  { x: 82, y: 18 },
  { x: 18, y: 50 },
  { x: 50, y: 50 },
  { x: 82, y: 50 },
  { x: 18, y: 82 },
  { x: 50, y: 82 },
  { x: 82, y: 82 },
];

function getMidNode(a: number, b: number): number | null {
  const rA = Math.floor(a / 3);
  const cA = a % 3;
  const rB = Math.floor(b / 3);
  const cB = b % 3;
  if ((rA + rB) % 2 === 0 && (cA + cB) % 2 === 0) {
    const mid = ((rA + rB) / 2) * 3 + (cA + cB) / 2;
    if (mid !== a && mid !== b) return mid;
  }
  return null;
}

export function PatternLockGrid({
  nodes,
  onNodesChange,
  onComplete,
  error = false,
  disabled = false,
  compact = false,
}: PatternLockGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef(false);
  const nodesRef = useRef<number[]>(nodes);
  nodesRef.current = nodes;

  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(
    null
  );

  const toGridCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return null;
      const x = ((clientX - rect.left) / rect.width) * 100;
      const y = ((clientY - rect.top) / rect.height) * 100;
      return {
        x: Math.max(0, Math.min(100, x)),
        y: Math.max(0, Math.min(100, y)),
      };
    },
    []
  );

  const hitTestNode = useCallback(
    (pt: { x: number; y: number }): number | null => {
      const hitRadius = 11.5;
      for (let idx = 0; idx < NODE_COORDS.length; idx++) {
        const c = NODE_COORDS[idx];
        const dx = pt.x - c.x;
        const dy = pt.y - c.y;
        if (Math.hypot(dx, dy) <= hitRadius) {
          return idx;
        }
      }
      return null;
    },
    []
  );

  const appendHitNode = useCallback(
    (hit: number, current: number[]): number[] => {
      if (current.includes(hit)) return current;
      const next = [...current];
      if (next.length > 0) {
        const prev = next[next.length - 1];
        const mid = getMidNode(prev, hit);
        if (mid !== null && !next.includes(mid)) {
          next.push(mid);
        }
      }
      next.push(hit);
      return next;
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    const pt = toGridCoords(e.clientX, e.clientY);
    if (!pt) return;
    activeRef.current = true;
    setPointerPos(pt);
    const hit = hitTestNode(pt);
    const initial = hit !== null ? [hit] : [];
    nodesRef.current = initial;
    onNodesChange(initial);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !activeRef.current) return;
    const pt = toGridCoords(e.clientX, e.clientY);
    if (!pt) return;
    setPointerPos(pt);
    const hit = hitTestNode(pt);
    if (hit !== null) {
      const updated = appendHitNode(hit, nodesRef.current);
      if (updated !== nodesRef.current) {
        nodesRef.current = updated;
        onNodesChange(updated);
      }
    }
  };

  const finishDrag = () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setPointerPos(null);
    if (nodesRef.current.length > 0) {
      onComplete?.(nodesRef.current);
    }
  };

  const strokeColor = error ? "#E11D48" : "#167BE0";
  const linePoints = nodes
    .map((idx) => `${NODE_COORDS[idx].x},${NODE_COORDS[idx].y}`)
    .join(" ");
  const lastNode = nodes.length > 0 ? NODE_COORDS[nodes[nodes.length - 1]] : null;

  return (
    <div
      ref={containerRef}
      dir="ltr"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className={`relative mx-auto touch-none select-none rounded-2xl border bg-slate-50/70 transition-colors ${
        error ? "border-rose-300 bg-rose-50/40" : "border-slate-200"
      } ${compact ? "w-44 h-44" : "w-56 h-56"} ${
        disabled ? "opacity-60 pointer-events-none" : "cursor-pointer"
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full block">
        {nodes.length >= 2 && (
          <polyline
            points={linePoints}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.85"
          />
        )}
        {activeRef.current && lastNode && pointerPos && (
          <line
            x1={lastNode.x}
            y1={lastNode.y}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeOpacity="0.45"
          />
        )}
        {NODE_COORDS.map((coord, idx) => {
          const isSelected = nodes.includes(idx);
          const isLast = nodes[nodes.length - 1] === idx;
          return (
            <g key={idx}>
              {isSelected && (
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isLast ? 8.2 : 6.8}
                  fill={error ? "rgba(225, 29, 72, 0.14)" : "rgba(22, 123, 224, 0.14)"}
                />
              )}
              <circle
                cx={coord.x}
                cy={coord.y}
                r={isSelected ? 3.5 : 2.8}
                fill={isSelected ? strokeColor : "#94A3B8"}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
