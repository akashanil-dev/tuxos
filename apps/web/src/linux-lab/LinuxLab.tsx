import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import type { AppViewProps } from '@tuxos/system';
import { isTerminalReply, MIB, readyImage, validateManifest, type LabManifest, type WorkerInput, type WorkerOutput } from './protocol';
import { acquireProfileLock, deleteSave, exportSave, importSave, readSave, writeSave, type LabSave } from './storage';
import '@xterm/xterm/css/xterm.css';
import './linux-lab.css';

type Phase = 'stopped' | 'starting' | 'running' | 'saving' | 'managing';
const pretty = (bytes: number) => `${(bytes / MIB).toFixed(1)} MiB`;

export default function LinuxLab({ system, windowId, args, setCloseGuard }: AppViewProps) {
  const [phase, setPhase] = useState<Phase>('stopped');
  const [user, setUser] = useState('');
  const [saved, setSaved] = useState<LabSave>();
  const [loginUser, setLoginUser] = useState<'tux' | undefined>('tux');
  const [passwordAuth, setPasswordAuth] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [persistent, setPersistent] = useState<boolean>();
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const worker = useRef<Worker | null>(null);
  const release = useRef<(() => void) | null>(null);
  const epoch = useRef(0), nextRequest = useRef(0);
  const manifest = useRef<LabManifest | null>(null);
  const saving = useRef(false);
  /** The prompt holds only a command that TuxOS typed, so a newer one may replace it. */
  const typed = useRef(false);
  const pending = useRef(new Map<number, { resolve(message: Extract<WorkerOutput, { type: 'saved' }>): void; reject(error: Error): void }>());
  const startupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autostarted = useRef(false);
  const busy = phase === 'starting' || phase === 'saving' || phase === 'managing';
  const legacy = saved?.manifest.id.startsWith('alpine-') ?? false;

  function dispose() {
    typed.current = false;
    epoch.current++;
    clearTimeout(startupTimer.current);
    worker.current?.terminate(); worker.current = null;
    release.current?.(); release.current = null;
    for (const request of pending.current.values()) request.reject(new Error('Linux Lab stopped.'));
    pending.current.clear();
  }
  useEffect(() => {
    let active = true;
    void system.user().then(async name => {
      const record = await readSave(name);
      if (active) { setUser(name); setSaved(record); setLoginUser(record ? record.manifest.loginUser : 'tux'); setPasswordAuth(record?.manifest.sudoAuth === 'password'); }
    }).catch(cause => { if (active) setError(String(cause)); });
    void navigator.storage?.persisted?.().then(value => { if (active) setPersistent(value); });
    return () => { active = false; dispose(); terminal.current?.dispose(); terminal.current = null; };
  }, [system]);

  useEffect(() => {
    const guard = () => !busy && (!dirty || globalThis.confirm('Leave Linux Lab without saving these changes? Your last saved session will be kept.'));
    setCloseGuard?.(guard);
    // Desktop already includes each window's close guard in its session leave guard.
    const leave = setCloseGuard ? undefined : system.registerLeaveGuard?.(`linux-lab:${windowId}`, guard);
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty || phase === 'saving' || phase === 'managing') { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => { setCloseGuard?.(null); leave?.(); window.removeEventListener('beforeunload', beforeUnload); };
  }, [dirty, busy, phase, system, windowId, setCloseGuard]);

  function send(message: WorkerInput, transfer: Transferable[] = []) { worker.current?.postMessage(message, transfer); }
  async function start() {
    if (!user || worker.current || busy) return;
    setPhase('starting'); setError(''); setNotice('Loading the shared Linux image…');
    const ticket = ++epoch.current;
    try {
      if (!navigator.locks || !globalThis.Worker || !globalThis.CompressionStream) throw new Error('Linux Lab needs a secure browser with Web Workers, Web Locks and compression support.');
      const unlock = await acquireProfileLock(user);
      if (epoch.current !== ticket) { unlock(); return; }
      release.current = unlock;
      const record = await readSave(user);
      let image: LabManifest;
      if (record) image = validateManifest(record.manifest);
      else {
        const response = await fetch('/linux-lab/manifest.json', { cache: 'no-cache' });
        if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
          console.error('Linux Lab: no image. Build it with npm run linux-lab:build.');
          throw new Error('Linux Lab isn’t available on this server right now. The rest of TuxOS works as usual.');
        }
        image = validateManifest(await response.json());
      }
      if (epoch.current !== ticket) return;
      manifest.current = image.ready && !record ? readyImage(image) : image; setSaved(record); setLoginUser(image.loginUser); setPasswordAuth(manifest.current.sudoAuth === 'password');
      terminal.current?.dispose();
      const term = new Terminal({ cols: 80, rows: 24, fontSize: 13, fontFamily: 'monospace', cursorBlink: true, screenReaderMode: true, disableStdin: true,
        theme: { background: '#0b1015', foreground: '#dce5ed', cursor: '#87d7a2' }, scrollback: 2000 });
      terminal.current = term; term.open(host.current!);
      term.writeln(record ? 'Restoring your saved Linux workspace…' : 'Starting Debian Linux…');
      const watchStartup = () => {
        clearTimeout(startupTimer.current);
        startupTimer.current = setTimeout(() => { if (epoch.current === ticket) { setError('Linux did not reach its shell within 90 seconds. Stop and retry on a device with more available memory.'); dispose(); setPhase('stopped'); } }, 90_000);
      };
      const runtime = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.current = runtime;
      term.onData(text => { if (worker.current === runtime && !saving.current) { if (!isTerminalReply(text)) { typed.current = false; setDirty(true); setPrompt(false); } send({ type: 'input', text }); } });
      runtime.onmessage = (event: MessageEvent<WorkerOutput>) => {
        if (epoch.current !== ticket) return;
        const message = event.data;
        if (message.type === 'output') term.write(message.bytes);
        else if (message.type === 'ready') { setPhase('running'); setNotice('Almost there…'); }
        else if (message.type === 'progress') { watchStartup(); setNotice(`Fetching your Linux machine… ${Math.round(message.loaded / message.total * 100)}% of ${pretty(message.total)}`); }
        else if (message.type === 'cold') { watchStartup(); manifest.current = { ...image, ready: undefined }; setPasswordAuth(image.sudoAuth === 'password'); setNotice('Starting Linux from the beginning. This takes about half a minute.'); }
        else if (message.type === 'password-setup') {
          clearTimeout(startupTimer.current); term.options.disableStdin = false;
          setNotice('Set your separate Linux password in the terminal. Nothing appears while you type. Save the session afterwards to keep it.'); term.focus();
        }
        else if (message.type === 'prompt') {
          setPrompt(message.value);
          if (message.value) { clearTimeout(startupTimer.current); if (!saving.current) term.options.disableStdin = false; setNotice('This is a real Linux machine. Type a command, or press a button below.'); term.focus(); }
        } else if (message.type === 'saved') { pending.current.get(message.request)?.resolve(message); pending.current.delete(message.request); }
        else if (message.request !== undefined) { pending.current.get(message.request)?.reject(new Error(message.message)); pending.current.delete(message.request); }
        else { setError(message.message); dispose(); setPhase('stopped'); }
      };
      runtime.onerror = event => { if (epoch.current === ticket) { setError(event.message || 'Linux runtime failed.'); dispose(); setPhase('stopped'); } };
      watchStartup();
      const state = record?.data.slice(0);
      send({ type: 'start', manifest: image, origin: location.origin, state }, state ? [state] : []);
    } catch (cause) {
      if (epoch.current !== ticket) return;
      dispose(); setPhase('stopped'); setError(cause instanceof Error ? cause.message : String(cause));
    }
  }
  // Another app can hand over a command. It is typed in but never run: the visitor presses Enter.
  const handedOver = args?.run;
  useEffect(() => { if (handedOver && user && phase === 'stopped' && autostarted.current) void start(); }, [handedOver, user]);
  useEffect(() => {
    if (!handedOver || phase !== 'running') return;
    if (!prompt && !typed.current) {
      if (terminal.current?.options.disableStdin === false) setNotice('Your command will be typed in when the current one finishes.');
      return;
    }
    void system.dispatch<string | undefined>('session.consumeLaunch', { id: windowId }).then(result => {
      if (!result.ok || !result.value || !worker.current) return;
      send({ type: 'input', text: `${typed.current ? '\x15' : ''}${result.value.replace(/[\x00-\x1f\x7f]+/g, ' ')}` });
      typed.current = true; setPrompt(false); setNotice('Your command is typed in. Press Enter to run it on real Linux.');
      terminal.current?.focus();
    });
  }, [handedOver, phase, prompt]);
  // Opening the app is asking for Linux: start straight away, unless the visitor is saving data.
  useEffect(() => {
    if (!user || autostarted.current || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    autostarted.current = true;
    void start();
  }, [user]);

  function run(command: string) {
    setDirty(true); setPrompt(false); send({ type: 'input', text: `${command}\r` }); terminal.current?.focus();
  }
  async function save() {
    if (!worker.current || !manifest.current || !prompt || phase !== 'running') return;
    setPhase('saving'); setError('');
    saving.current = true;
    if (terminal.current) terminal.current.options.disableStdin = true;
    try {
      const request = ++nextRequest.current;
      const result = await new Promise<Extract<WorkerOutput, { type: 'saved' }>>((resolve, reject) => {
        const timer = setTimeout(() => { pending.current.delete(request); dispose(); reject(new Error('Saving timed out and Linux was stopped. Your previous save is kept.')); }, 60_000);
        pending.current.set(request, { resolve: message => { clearTimeout(timer); resolve(message); }, reject: cause => { clearTimeout(timer); reject(cause); } });
        send({ type: 'save', request });
      });
      const record: LabSave = { user, manifest: manifest.current, data: result.data, savedAt: Date.now(), rawBytes: result.rawBytes };
      await writeSave(record); setSaved(record); setDirty(false);
      setNotice(`Saved ${pretty(record.data.byteLength)} on this device.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { saving.current = false; if (terminal.current) terminal.current.options.disableStdin = !worker.current; setPhase(worker.current ? 'running' : 'stopped'); }
  }
  function stop() {
    if (phase === 'saving' || dirty && !confirm('Stop without saving? Your last saved session will be kept.')) return;
    dispose(); setPhase('stopped'); setDirty(false); setPrompt(false); setNotice('Linux stopped. Your last saved session is kept on this device.');
  }
  function download() {
    if (!saved) return;
    const url = URL.createObjectURL(exportSave(saved)); const link = document.createElement('a');
    link.href = url; link.download = `tuxos-linux-${user}.tuxlab`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function manageSave(operation: () => Promise<void>) {
    if (!user || phase !== 'stopped') return;
    setPhase('managing'); setError('');
    let unlock: (() => void) | undefined;
    try { unlock = await acquireProfileLock(user); await operation(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { unlock?.(); setPhase('stopped'); }
  }
  async function restore(file?: File) {
    if (!file) return;
    await manageSave(async () => {
      const record = await importSave(file, user);
      if (await readSave(user) && !confirm('Replace the saved Linux session for this profile? Download the current save first if you need it.')) return;
      await writeSave(record); setSaved(record); setLoginUser(record.manifest.loginUser); setPasswordAuth(record.manifest.sudoAuth === 'password'); setNotice('Backup imported. Start Linux to resume it.');
    });
  }
  async function removeSave() {
    await manageSave(async () => {
      if (!confirm('Delete this profile’s saved Linux session from this browser? Download a backup first if you need it.')) return;
      await deleteSave(user); setSaved(undefined); setLoginUser('tux'); setPasswordAuth(false); setNotice('Saved session deleted.');
    });
  }
  return <div className="linux-lab">
    <header className="lab-header"><div><span className="lab-eyebrow">Real programs · Local workspace</span><h1>Linux Lab</h1><p>Not a simulation: Debian Linux runs inside this window. Break it if you like, your computer is not affected.</p></div><span className={`lab-state ${phase}`}>{phase}</span></header>
    <div className="lab-controls">
      {phase === 'stopped' || phase === 'managing' ? <button className="lab-primary" disabled={!user || busy} onClick={() => void start()}>{saved ? 'Resume Linux' : 'Start Linux'}</button> : <><button className="lab-primary" disabled={!prompt || phase !== 'running'} onClick={() => void save()}>{phase === 'saving' ? 'Saving…' : 'Save session'}</button><button disabled={phase === 'saving'} onClick={stop}>Stop Linux</button></>}
      <span>{dirty ? 'Unsaved changes' : saved ? `Last save: ${pretty(saved.data.byteLength)}` : 'No saved session yet'}</span>
    </div>
    {error && <p className="lab-error" role="alert">{error}</p>}
    {notice && <p className="lab-notice" role="status">{notice}</p>}
    <div className="lab-terminal" ref={host} aria-label="Real Linux terminal" />
    {!legacy && loginUser && <section className="lab-try" aria-label="Try a command">{[['cat /etc/os-release', 'Which Linux is this?'], ['ls -la /', 'Look around'], ['cmatrix', 'The Matrix (press q to leave)'], ['neofetch', 'About this machine (takes a moment)']].map(([command, label]) => <button key={command} disabled={!prompt || phase !== 'running'} title={command} onClick={() => run(command!)}><strong>{label}</strong><code>{command}</code></button>)}</section>}
    {legacy && <p className="lab-notice">This saved workspace uses the older Alpine image. To switch to Debian and apt, download your last save under Storage and backups, stop Linux, then delete the local save and start again. Your Alpine backup remains resumable.</p>}
    {!legacy && !loginUser && <p className="lab-notice">This workspace uses an older root-only image. To get the tux user and sudo, download your last save under Storage and backups, stop Linux, delete the local save, and start fresh. The backup remains resumable.</p>}
    {!legacy && <section className="lab-packages" aria-label="Available Linux packages"><h2>Install something real</h2><p>{loginUser && <>You start as <code>tux</code>. {passwordAuth ? <>Use your separate Linux password when <code>sudo</code> asks in the terminal. Input stays hidden. Run <code>passwd</code> to change it.</> : <><code>sudo</code> gives you administrator rights without a password here. On your own computer it asks for yours.</>} </>}Each button types an actual <code>{loginUser ? 'sudo apt install' : 'apt install'}</code> command. Dependencies are included. Use <code>{loginUser ? 'sudo apt remove NAME' : 'apt remove NAME'}</code> to remove a package.</p><div>{['nano', 'tree', 'jq', 'bash', 'git', 'python3', 'cowsay', 'lolcat'].map(name => <button key={name} disabled={!prompt || phase !== 'running'} onClick={() => run(`${loginUser ? 'sudo ' : ''}apt install -y ${name}`)}>Install {name}</button>)}</div></section>}
    <details className="lab-storage"><summary>Storage and backups</summary><p>Each package is limited to 64 MiB unpacked; the complete catalog with dependencies is limited to 192 MiB. Each compressed session save is limited to 64 MiB, with 256 MiB for all Linux Lab saves in this browser. Saves include the running machine and filesystem; they do not use your TuxOS account storage.</p><p>Finish commands before saving. Browser data can be cleared, so download important work. Files in Linux Lab are separate from the teaching desktop’s Files app.</p>
      <div><button disabled={!saved} onClick={download}>Download last save</button><label className="lab-import">Import backup<input type="file" accept=".tuxlab" disabled={phase !== 'stopped' || !user} onChange={event => { void restore(event.target.files?.[0]); event.target.value = ''; }} /></label><button disabled={phase !== 'stopped' || !saved} onClick={() => void removeSave()}>Delete local save</button><button disabled={persistent === true} onClick={() => void navigator.storage?.persist?.().then(value => { setPersistent(value); setNotice(value ? 'Persistent storage granted. Downloads are still useful backups.' : 'The browser did not grant persistent storage. Keep a downloaded backup.'); }).catch(cause => setError(String(cause)))}>{persistent ? 'Persistent storage granted' : 'Keep browser storage'}</button></div>
    </details>
  </div>;
}
