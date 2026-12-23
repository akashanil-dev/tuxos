import { useEffect, useRef, useState } from 'react';
import { BootCommandLine, BootEntryEditor, FirmwareScreen, MemoryTest, RecoveryScreen } from './GrubScreens';

type Entry = { label: string; action: 'boot' | 'advanced' | 'memtest' | 'firmware' | 'back' | 'recovery' };

const MAIN: Entry[] = [
  { label: 'TuxOS GNU/Linux', action: 'boot' },
  { label: 'Advanced options for TuxOS GNU/Linux', action: 'advanced' },
  { label: 'Memory test (memtest86+)', action: 'memtest' },
  { label: 'UEFI Firmware Settings', action: 'firmware' },
];

const ADVANCED: Entry[] = [
  { label: 'TuxOS GNU/Linux, with Linux 6.10.0-tuxos', action: 'boot' },
  { label: 'TuxOS GNU/Linux, with Linux 6.10.0-tuxos (recovery mode)', action: 'recovery' },
];

const COUNTDOWN = 5;

/**
 * The boot menu a Linux PC shows first. Arrow keys move, Enter picks, and after a few seconds the
 * highlighted entry boots on its own; any key stops the countdown, as in real GRUB.
 */
export function Grub({ onBoot, onMemoryTest }: { onBoot(mode: 'normal' | 'recovery'): void; onMemoryTest?(): void }) {
  const [menu, setMenu] = useState<Entry[]>(MAIN);
  const [selected, setSelected] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(COUNTDOWN);
  const [page, setPage] = useState<'menu' | 'memtest' | 'firmware' | 'recovery' | 'editor' | 'command'>('menu');
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => { if (page === 'menu') list.current?.focus(); }, [page, menu]);

  useEffect(() => {
    if (seconds === null) return;
    if (seconds === 0) return onBoot('normal');
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, onBoot]);

  function choose(entry: Entry) {
    setSeconds(null);
    if (entry.action === 'boot') onBoot('normal');
    else if (entry.action === 'recovery') setPage('recovery');
    else if (entry.action === 'advanced') { setMenu(ADVANCED); setSelected(0); setPage('menu'); }
    else if (entry.action === 'back') { setMenu(MAIN); setSelected(1); setPage('menu'); }
    else if (entry.action === 'memtest') { onMemoryTest?.(); setPage('memtest'); }
    else setPage('firmware');
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (page !== 'menu') return;
      setSeconds(null);
      if (event.target instanceof Element && event.target.closest('button') && ['Enter', ' '].includes(event.key)) return;
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(event.key)) event.preventDefault();
      if (event.key === 'ArrowDown') setSelected((index) => Math.min(menu.length - 1, index + 1));
      else if (event.key === 'ArrowUp') setSelected((index) => Math.max(0, index - 1));
      else if (event.key === 'Home') setSelected(0);
      else if (event.key === 'End') setSelected(menu.length - 1);
      else if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) choose(menu[selected]!);
      else if (event.key === 'Escape' && menu === ADVANCED) choose({ label: '', action: 'back' });
      else if (event.key === 'e') { event.preventDefault(); setPage('editor'); }
      else if (event.key === 'c') { event.preventDefault(); setPage('command'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const back = () => setPage('menu');
  if (page === 'editor') return <BootEntryEditor entry={menu[selected]!.label} action={menu[selected]!.action} onBack={back} onBoot={() => choose(menu[selected]!)} />;
  if (page === 'command') return <BootCommandLine onBack={back} onBoot={() => onBoot('normal')} />;
  if (page === 'memtest') return <MemoryTest onBack={back} />;
  if (page === 'firmware') return <FirmwareScreen onBack={back} />;
  if (page === 'recovery') return <RecoveryScreen onBack={back} onResume={() => onBoot('recovery')} />;

  return <main className="boot-console grub" onPointerDown={() => setSeconds(null)}>
    <div className="grub-frame">
      <p className="grub-title">GNU GRUB  version 2.12</p>
      <div className="grub-box">
        <ul ref={list} className="grub-menu" role="listbox" aria-label="Boot menu" tabIndex={0} aria-activedescendant={`grub-entry-${selected}`} aria-describedby="grub-help">
          {menu.map((entry, index) => <li
            key={entry.label}
            id={`grub-entry-${index}`}
            role="option"
            aria-selected={index === selected}
            className={index === selected ? 'selected' : ''}
            onClick={() => { setSelected(index); choose(entry); }}
          >{index === selected ? '*' : ' '}{entry.label}</li>)}
        </ul>
      </div>
      <div id="grub-help" className="grub-help">
        <p>Use the ↑ and ↓ keys to select which entry is highlighted.</p>
        <p>Press enter to boot the selected OS, 'e' to edit the commands</p>
        <p>before booting or 'c' for a command-line.</p>
        <p>{menu === ADVANCED ? <button onClick={() => choose({ label: '', action: 'back' })}>Press Esc to return to the main menu.</button> : ' '}</p>
        {seconds !== null && <p>The highlighted entry will be executed automatically in {seconds}s.</p>}
      </div>
    </div>
  </main>;
}
