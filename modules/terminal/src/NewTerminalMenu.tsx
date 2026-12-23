import type { AppViewProps } from '@tuxos/system';
import { useEffect, useRef, useState } from 'react';

const CHOICES = [
  { app: 'terminal', title: 'Practice', detail: 'Opens at once. Shares your Files and works with lessons.' },
  { app: 'linux-lab', title: 'Real Linux', detail: 'A Debian machine in Linux Lab. Takes a few seconds and has its own files.' },
];

/** Says which kind of terminal this is, and opens another of either kind. */
export function NewTerminalMenu({ system }: { system: AppViewProps['system'] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const bar = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    bar.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const away = (event: PointerEvent) => { if (!bar.current?.contains(event.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  return <div className="terminal-bar" ref={bar} onKeyDown={event => {
    if (!open) return;
    if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); button.current?.focus(); }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]')];
    items[(items.indexOf(document.activeElement as HTMLElement) + 1) % items.length]?.focus();
  }}>
    <span>{error || 'Practice terminal'}</span>
    <button ref={button} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)}>New terminal ▾</button>
    {open && <div className="terminal-menu" role="menu" aria-label="New terminal">{CHOICES.map(choice => <button key={choice.app} role="menuitem" onClick={() => {
      setOpen(false); setError('');
      void system.openApp(choice.app).then(result => { if (!result.ok) setError(result.error.message); });
    }}><strong>{choice.title}</strong><small>{choice.detail}</small></button>)}</div>}
  </div>;
}
