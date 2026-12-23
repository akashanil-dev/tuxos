import { useEffect, useRef, useState } from 'react';
import { Tux } from '../desktop/Tux';

const SPLASH_MS = 1300;

/** The first thing a visitor sees: a short, friendly start-up. Esc shows the boot menu, as on many real PCs. */
export function WelcomeSplash({ onDone, onBootMenu }: { onDone(): void; onBootMenu(): void }) {
  const [leaving, setLeaving] = useState(false);
  const actions = useRef({ onDone, onBootMenu });
  actions.current = { onDone, onBootMenu };

  useEffect(() => {
    if (leaving) { actions.current.onDone(); return; }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setLeaving(true), still ? 300 : SPLASH_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') actions.current.onBootMenu();
      else if (event.key === 'Enter' || event.key === ' ') setLeaving(true);
    };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [leaving]);

  return <main className="welcome-splash" aria-label="Starting TuxOS">
    <div className="welcome-tux"><Tux /></div>
    <h1>TuxOS</h1>
    <p>Try Linux. Nothing to install.</p>
    <span className="splash-progress" role="status" aria-label="Starting"><i /></span>
    {!leaving && <button type="button" onClick={onBootMenu}>Boot menu <kbd>Esc</kbd></button>}
  </main>;
}
