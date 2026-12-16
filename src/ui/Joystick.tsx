import React, { useEffect, useRef } from 'react';

const REACH = 46;

/** Walks the shopper: the knob follows the finger (or the mouse) and springs back when let go. */
export const Joystick: React.FC<{ onMove: (right: number, forward: number, sprint: boolean) => void }> = ({ onMove }) => {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);

  const follow = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    const reach = Math.max(24, Math.min(REACH, r.width * 0.38));
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const far = Math.hypot(dx, dy) || 1;
    const k = Math.min(far, reach) / far;
    knob.current!.style.transform = `translate3d(${dx * k}px, ${dy * k}px, 0)`;
    const push = Math.min(far, reach) / reach;
    if (push < 0.14) onMove(0, 0, false);
    else onMove((dx * k) / reach, (-dy * k) / reach, push > 0.88);
  };
  const release = () => {
    if (pointer.current === null) return;
    pointer.current = null;
    if (knob.current) knob.current.style.transform = '';
    onMove(0, 0, false);
  };
  // never keep walking when the control disappears or the window loses the finger
  const latest = useRef(release);
  latest.current = release;
  useEffect(() => {
    const stop = () => latest.current();
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      stop();
    };
  }, []);

  return (
    <div className="joystick-zone">
      <div
        ref={base}
        className="joystick-base"
        onTouchStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          follow(e);
        }}
        onPointerMove={(e) => e.pointerId === pointer.current && follow(e)}
        onPointerUp={(e) => e.pointerId === pointer.current && release()}
        onPointerCancel={(e) => e.pointerId === pointer.current && release()}
        onLostPointerCapture={(e) => e.pointerId === pointer.current && release()}
      >
        <svg className="joystick-ways" viewBox="0 0 120 120" aria-hidden="true">
          <path d="M54 15l6-6 6 6M54 105l6 6 6-6M15 54l-6 6 6 6M105 54l6 6-6 6" />
        </svg>
        <div ref={knob} className="joystick-knob" />
      </div>
    </div>
  );
};
