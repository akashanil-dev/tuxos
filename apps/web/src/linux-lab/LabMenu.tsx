import { useEffect, useRef, useState } from 'react';

const TRY = [['cat /etc/os-release', 'Which Linux is this?'], ['cmatrix', 'The Matrix (q leaves)'], ['neofetch', 'About this machine']] as const;
const BUNDLED = [['cowsay', 'a talking cow'], ['lolcat', 'rainbow text'], ['tree', 'folders as a tree'], ['nano', 'a simple editor'], ['jq', 'reads JSON'], ['git', 'version control, takes minutes'], ['python3', 'the language, takes minutes']] as const;
const ONLINE = [['sl', 'a train for bad typists'], ['htop', 'what is running'], ['ninvaders', 'Space Invaders'], ['vim', 'the famous editor'], ['tmux', 'split your terminal']] as const;

/** The slim bar above the terminal: what is going on, programs to try, and the rarely needed machine options. */
export function LabMenu({ status, ready, idle, user, root, online, run, download, restore, startOver }: {
  status: string; ready: boolean; idle: boolean; user: string; root: boolean; online: boolean;
  run(command: string): void; download(): void; restore(file: File): void; startOver(): void;
}) {
  const [open, setOpen] = useState<'programs' | 'machine' | null>(null);
  /** Something that replaces the machine, waiting for a second click here instead of a system dialog. */
  const [asking, setAsking] = useState<{ text: string; action: string; go(): void } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(null); setAsking(null); };
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!bar.current?.contains(event.target as Node)) close(); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const toggle = (menu: 'programs' | 'machine') => { setAsking(null); setOpen(open === menu ? null : menu); };
  const pick = (action: () => void) => () => { close(); action(); };
  const install = (list: readonly (readonly [string, string])[]) => list.map(([name, about]) =>
    <button key={name} disabled={!ready} aria-label={`Install ${name}`} onClick={pick(() => run(`${root ? '' : 'sudo '}apt install -y ${name}`))}><strong>{name}</strong><small>{about}</small></button>);
  return <div className="lab-bar" ref={bar} onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); close(); } }}>
    <span role="status">{status}</span>
    <button aria-expanded={open === 'programs'} onClick={() => toggle('programs')}>Programs ▾</button>
    <button aria-expanded={open === 'machine'} aria-label="Machine options" title="Machine options" onClick={() => toggle('machine')}>⋯</button>
    {open === 'programs' && <section className="lab-menu" aria-label="Programs">
      <h2>Try</h2><div>{TRY.map(([command, about]) => <button key={command} disabled={!ready} onClick={pick(() => run(command))}><strong>{command}</strong><small>{about}</small></button>)}</div>
      <h2>Install</h2><div>{install(BUNDLED)}{online && install(ONLINE)}</div>
      <p>{online ? <>Thousands more: <code>apt search WORD</code>, then <code>sudo apt install NAME</code>.</> : <>Or type <code>sudo apt install NAME</code>.</>} Remove one with <code>sudo apt remove NAME</code>.</p>
    </section>}
    {open === 'machine' && <section className="lab-menu lab-machine" aria-label="Machine options">
      {asking ? <div role="alertdialog" aria-label={asking.action}><p>{asking.text}</p><button className="danger" onClick={pick(asking.go)}>{asking.action}</button><button autoFocus onClick={() => setAsking(null)}>Cancel</button></div> : <>
        <p>Your files and programs are kept in this browser by themselves.</p>
        <button disabled={!user} onClick={pick(download)}><strong>Download a copy</strong><small>A backup, or to move to another computer</small></button>
        <label className="lab-import"><strong>Use a copy…</strong><small>Replaces this machine with a .tuxlab file</small><input type="file" accept=".tuxlab" disabled={!user || !idle} onChange={event => {
          const file = event.target.files?.[0]; event.target.value = '';
          if (file) setAsking({ text: 'Replace this Linux machine with the copy? Its files and programs will be gone.', action: 'Replace', go: () => restore(file) });
        }} /></label>
        <button disabled={!user || !idle} onClick={() => setAsking({ text: 'Delete this Linux machine and start with a fresh one? Its files and programs will be gone.', action: 'Start over', go: startOver })}><strong>Start over</strong><small>A fresh machine</small></button>
      </>}
    </section>}
  </div>;
}
