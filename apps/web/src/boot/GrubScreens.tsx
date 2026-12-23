import { useEffect, useRef, useState } from 'react';

function useKeys(handle: (event: KeyboardEvent) => void) {
  useEffect(() => { window.addEventListener('keydown', handle); return () => window.removeEventListener('keydown', handle); }, [handle]);
}
function useConsoleFocus() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return ref;
}
const fromButton = (event: KeyboardEvent) => event.target instanceof Element && Boolean(event.target.closest('button'));
const bar = (value: number) => '#'.repeat(Math.floor(value / 5)).padEnd(20, ' ');
const PATTERNS = ['Address test, own address', 'Moving inversions, ones & zeroes', 'Moving inversions, random pattern', 'Block move, 64-byte blocks'];

export function MemoryTest({ onBack }: { onBack(): void }) {
  const reduced = useRef(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const [progress, setProgress] = useState(reduced.current ? 100 : 0);
  const [passes, setPasses] = useState(reduced.current ? 1 : 0);
  const [paused, setPaused] = useState(reduced.current);
  const [ticks, setTicks] = useState(0);
  const focus = useConsoleFocus();
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => {
      setTicks(value => value + 1);
      if (progress === 100) setProgress(0);
      else { setProgress(progress + 1); if (progress === 99) setPasses(value => value + 1); }
    }, 250);
    return () => clearTimeout(timer);
  }, [progress, paused]);
  const restart = () => { setProgress(0); setPaused(reduced.current); };
  useKeys(event => {
    if (event.key === 'Escape') { event.preventDefault(); onBack(); }
    else if (!fromButton(event) && event.code === 'Space') { event.preventDefault(); setPaused(value => !value); }
    else if (event.key === 'F2') { event.preventDefault(); restart(); }
  });
  const seconds = Math.floor(ticks / 4), stage = Math.min(3, Math.floor(progress / 25));
  return <main className="boot-console memtest" aria-label="Memory test">
    <div className="memtest-display" ref={focus} tabIndex={-1}>
      <section className="memtest-top">
        <div className="memtest-hardware"><h1>Memtest86<span>+</span></h1><pre>{'CLK/Temp:       --        --\nL1 Cache:       --        --\nL2 Cache:       --        --\nL3 Cache:       --        --\nMemory  :    16 GiB       --'}</pre></div>
        <div className="memtest-current"><div>TuxOS virtual machine</div><div role="progressbar" aria-label="Pass progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>Pass {String(progress).padStart(3)}% [{bar(progress)}]</div><div>Test {String(progress === 100 ? 100 : progress % 25 * 4).padStart(3)}% [{bar(progress === 100 ? 100 : progress % 25 * 4)}]</div><div>Test #{stage + 1} [{PATTERNS[stage]}]</div><div>Testing: 0K - 16G [16G of 16G]</div><div>Pattern: {['00000000', 'ffffffff', 'a5a5a5a5', '55555555'][stage]}</div></div>
      </section>
      <section className="memtest-summary"><div>CPU: 1 virtual core<br />RAM: 16 GiB test fixture</div><div>Time: {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}　 Status: {paused ? 'Paused' : 'Testing'}<br />Pass: {passes}　　　 Errors: 0</div></section>
      <div className="memtest-log"><pre>{'  Test   Pass        Failing Address          Expected   Actual     Err-Bits\n  ----   ----        ---------------          --------   --------   --------'}</pre><p role="status">{passes > 0 ? 'Pass complete, no errors in the simulated test.' : 'Testing memory...'}</p></div>
      <div className="memtest-note">TuxOS simulation. No physical memory is tested.</div>
      <footer className="memtest-keys"><button onClick={onBack}>&lt;Esc&gt; Exit</button><button aria-pressed={paused} onClick={() => setPaused(value => !value)}>&lt;Space&gt; {paused ? 'Continue' : 'Pause'}</button><button onClick={restart}>&lt;F2&gt; Restart pass</button></footer>
    </div>
  </main>;
}

export function FirmwareScreen({ onBack }: { onBack(): void }) {
  const focus = useConsoleFocus();
  useKeys(event => { if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key !== 'Tab' && !fromButton(event)) { event.preventDefault(); onBack(); } });
  return <main className="boot-console firmware-console"><div ref={focus} tabIndex={-1}>
    <p>Entering firmware setup...</p><p>error: firmware setup is unavailable in this browser.</p>
    <p>A real UEFI system would leave GRUB and open its firmware setup utility.</p>
    <button onClick={onBack}>Press any key to return to the boot menu...</button>
  </div></main>;
}

const RECOVERY = [
  ['resume', 'Resume normal boot'], ['clean', 'Try to make free space'],
  ['dpkg', 'Repair broken packages'], ['fsck', 'Check all file systems'],
  ['grub', 'Update grub bootloader'], ['network', 'Enable networking'],
  ['root', 'Drop to root shell prompt'], ['system-summary', 'System summary'],
] as const;
const RECOVERY_OUTPUT: Record<string, string> = {
  clean: 'Package cache cleanup\n\nNo package cache is changed in this boot-menu simulation.',
  dpkg: 'Checking package configuration...\n\nNo installed packages are changed in this boot-menu simulation.',
  fsck: 'Filesystem check\n\nNo disk is scanned or repaired in this boot-menu simulation.',
  grub: 'Bootloader configuration\n\nNo bootloader is written in this boot-menu simulation.',
  network: 'Network configuration\n\nThe browser manages networking. No network settings are changed.',
  'system-summary': 'System summary\n\nSystem:       TuxOS\nEnvironment:  Browser simulation\nBoot mode:    Recovery\nFilesystem:   Unchanged\n\nHardware information is not probed by this menu.',
};
export function RecoveryScreen({ onBack, onResume }: { onBack(): void; onResume(): void }) {
  const [selected, setSelected] = useState(0);
  const [task, setTask] = useState<string | null>(null);
  const focus = useConsoleFocus();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { if (!task) list.current?.focus(); }, [task]);
  function choose(index: number) { const name = RECOVERY[index]![0]; if (name === 'resume') onResume(); else setTask(name); }
  useKeys(event => {
    if (event.key === 'Escape') { event.preventDefault(); if (task) setTask(null); else onBack(); return; }
    if (task || fromButton(event)) return;
    if (['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].includes(event.key)) event.preventDefault();
    if (event.key === 'ArrowUp') setSelected(value => Math.max(0, value - 1));
    if (event.key === 'ArrowDown') setSelected(value => Math.min(RECOVERY.length - 1, value + 1));
    if (event.key === 'Home') setSelected(0);
    if (event.key === 'End') setSelected(RECOVERY.length - 1);
    if (event.key === 'Enter' && !event.repeat) choose(selected);
  });
  if (task === 'root') return <BootCommandLine recovery onBack={() => setTask(null)} onBoot={onResume} />;
  if (task) return <main className="boot-console recovery-output"><div ref={focus} tabIndex={-1}><pre>{RECOVERY_OUTPUT[task]}</pre><button autoFocus onClick={() => setTask(null)}>Return to recovery menu</button><p>Press Esc to return.</p></div></main>;
  return <main className="boot-console recovery-console" aria-label="Recovery mode">
    <div className="recovery-dialog" role="group" aria-labelledby="recovery-title">
      <h1 id="recovery-title">Recovery Menu (filesystem state: read-only)</h1>
      <ul ref={list} className="recovery-menu" role="listbox" aria-label="Recovery options" tabIndex={0} aria-activedescendant={`recovery-${selected}`}>
        {RECOVERY.map(([name, description], index) => <li id={`recovery-${index}`} key={name} role="option" aria-selected={selected === index} className={selected === index ? 'selected' : ''} onClick={() => { setSelected(index); list.current?.focus(); }} onDoubleClick={() => choose(index)}><span>{name}</span><span>{description}</span></li>)}
      </ul>
      <div className="recovery-actions"><button onClick={() => choose(selected)}>&lt;Ok&gt;</button><button onClick={onBack}>&lt;Cancel&gt;</button></div>
    </div>
    <footer className="recovery-help">↑↓ Select　 Enter: OK　 Esc: Back<br /><span>TuxOS recovery simulation</span></footer>
  </main>;
}

export function BootCommandLine({ recovery = false, onBack, onBoot }: { recovery?: boolean; onBack(): void; onBoot(): void }) {
  const [lines, setLines] = useState<string[]>([]), [input, setInput] = useState('');
  const tail = useRef<HTMLDivElement>(null);
  useEffect(() => { tail.current?.scrollIntoView?.({ block: 'nearest' }); }, [lines]);
  useKeys(event => { if (event.key === 'Escape' || (recovery && event.ctrlKey && event.key === 'd')) { event.preventDefault(); onBack(); } });
  const prompt = recovery ? 'root@tuxos:~#' : 'grub>';
  function run() {
    const command = input.trim(); setInput('');
    if (command === 'clear') { setLines([]); return; }
    if (['exit', 'normal', 'reboot'].includes(command)) { onBack(); return; }
    if (command === 'boot' || command === 'resume') { onBoot(); return; }
    const response = !command ? '' : command === 'help'
      ? 'Available in this simulation: help, clear, exit, normal, boot, resume, reboot'
      : recovery ? `${command.split(' ')[0]}: unavailable in the boot-menu simulation` : `error: can't find command '${command.split(' ')[0]}'.`;
    setLines(value => [...value, `${prompt} ${command}`, ...(response ? [response] : [])].slice(-100));
  }
  return <main className="boot-console boot-command" aria-label={recovery ? 'Recovery shell' : 'GRUB command line'}>
    {!recovery && <p className="grub-title">GNU GRUB version 2.12</p>}
    <p>{recovery ? 'Recovery shell preview. Type exit to return to the recovery menu.' : 'Minimal command-line interface. Press ESC to return to the menu.'}</p>
    <p>TuxOS simulation. Type help for available commands.</p>
    <pre>{lines.join('\n')}</pre>
    <form onSubmit={event => { event.preventDefault(); run(); }}><label htmlFor="boot-command-input">{prompt} </label><input id="boot-command-input" autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} value={input} onChange={event => setInput(event.target.value)} aria-label={recovery ? 'Recovery command' : 'GRUB command'} /></form><div ref={tail} />
  </main>;
}

export function BootEntryEditor({ entry: label, action, onBack, onBoot }: { entry: string; action: string; onBack(): void; onBoot(): void }) {
  const recovery = action === 'recovery';
  const [entry, setEntry] = useState(action === 'firmware' ? `setparams '${label}'\n\tfwsetup` : action === 'memtest' ? `setparams '${label}'\n\tlinux /boot/memtest86+.bin` : action === 'advanced' ? `submenu '${label}' {\n\tmenuentry 'TuxOS GNU/Linux, with Linux 6.10.0-tuxos'\n\tmenuentry 'TuxOS GNU/Linux, with Linux 6.10.0-tuxos (recovery mode)'\n}` : `setparams '${label}'\n\tinsmod gzio\n\tinsmod part_gpt\n\tinsmod ext2\n\tset root='hd0,gpt2'\n\tlinux /boot/vmlinuz-6.10.0-tuxos root=/dev/sda2 ro ${recovery ? 'recovery nomodeset' : 'quiet splash'}\n\tinitrd /boot/initrd.img-6.10.0-tuxos`);
  useKeys(event => { if (event.key === 'Escape') { event.preventDefault(); onBack(); } else if (event.key === 'F10' || event.ctrlKey && event.key === 'x') { event.preventDefault(); onBoot(); } });
  return <main className="boot-console grub"><div className="grub-frame"><p className="grub-title">GNU GRUB version 2.12</p><textarea className="grub-entry-editor grub-box" aria-label="Boot entry" autoFocus spellCheck={false} value={entry} onChange={event => setEntry(event.target.value)} /><div className="grub-help"><p>Ctrl-x or F10: boot selected entry. Esc: discard edits and return.</p><p>TuxOS entry preview; edited parameters are not applied to a real kernel.</p><button onClick={onBoot}>[ Boot ]</button>{' '}<button onClick={onBack}>[ Cancel ]</button></div></div></main>;
}
