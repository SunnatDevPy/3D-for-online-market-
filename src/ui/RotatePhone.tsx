import React, { useEffect, useState } from 'react';

const UPRIGHT = '(orientation: portrait) and (pointer: coarse)';

/** Android can turn the picture itself once it is full screen; on an iPhone the person has to turn the phone. */
async function turnScreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen();
    await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
  } catch {
    // not supported: the animation on the screen says what to do
  }
}

/** Covers the shop while a phone is held upright, and goes away by itself as soon as it is turned. */
export const RotatePhone: React.FC = () => {
  const [upright, setUpright] = useState(() => window.matchMedia(UPRIGHT).matches);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(UPRIGHT);
    const update = () => setUpright(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (!upright || skipped) return null;
  return (
    <div className="rotate-overlay" id="rotate-overlay" role="dialog" aria-modal="true" aria-labelledby="rotate-title">
      <div className="rotate-stage" aria-hidden="true">
        <svg className="rotate-arrow" viewBox="0 0 200 200">
          <path d="M 38 62 A 74 74 0 0 1 162 62" />
          <path d="M 166 36 L 163 64 L 136 58" />
        </svg>
        <div className="rotate-phone">
          <div className="rotate-screen">
            <i />
            <i />
            <i />
          </div>
        </div>
      </div>
      <h2 id="rotate-title">Telefonni 90° ga buring</h2>
      <p>Yotiq holatda do&apos;kon kattaroq ko&apos;rinadi va yurish qulayroq bo&apos;ladi.</p>
      <button type="button" className="primary-cta" id="rotate-fullscreen-btn" onClick={() => void turnScreen()}>
        To&apos;liq ekranda ochish
      </button>
      <button type="button" className="rotate-skip" id="rotate-skip-btn" onClick={() => setSkipped(true)}>
        Tik holatda davom etish
      </button>
    </div>
  );
};
