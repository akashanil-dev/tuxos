import { useEffect, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import type { AppViewProps } from '@tuxos/system';
import { isTerminalReply, MIB, readyImage, validateManifest, type LabManifest, type WorkerInput, type WorkerOutput } from './protocol';
import { acquireProfileLock, deleteSave, exportSave, importSave, readSave, writeSave } from './storage';
import { LabMenu } from './LabMenu';
import '@xterm/xterm/css/xterm.css';
import './linux-lab.css';

type Phase = 'stopped' | 'starting' | 'running';
const pretty = (bytes: number) => `${Math.round(bytes / MIB)} MB`;
const reason = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

/** The machine is kept by itself: this long after the last command, and not more often than this. */
const SAVE_AFTER = 3000, SAVE_EVERY = 20_000;

/** Machines whose window has closed and that are still being kept, by user. Opening the app again waits for them. */
const closing = new Map<string, Promise<void>>();
/** What could not be kept when a window closed, to say when the app opens again. */
const lost = new Map<string, string>();

/** A running machine. It can outlive its window for the moments it takes to keep the latest changes. */
interface Machine {
  worker: Worker; user: string; image: LabManifest; release(): void;
  dirty: boolean; saving?: Promise<void>; savedAt: number; savedBytes: number; request: number;
  waiting: Map<number, { resolve(bytes: number): void; reject(cause: Error): void }>;
}
function keep(machine: Machine, last = false): Promise<void> {
  const request = ++machine.request;
  machine.dirty = false;
  const saving = new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Keeping your Linux machine took too long, so your latest changes were not kept.')), 90_000);
    const settle = <T,>(then: (value: T) => void) => (value: T) => { clearTimeout(timer); machine.waiting.delete(request); then(value); };
    machine.waiting.set(request, { resolve: settle(resolve), reject: settle(reject) });
    machine.worker.postMessage({ type: 'save', request, user: machine.user, manifest: machine.image, closing: last } satisfies WorkerInput);
  }).then(bytes => { machine.savedBytes = bytes; }, cause => { machine.dirty = true; machine.savedBytes = Math.max(machine.savedBytes, 90 * MIB); throw cause; })
    .finally(() => { machine.savedAt = Date.now(); machine.saving = undefined; });
  machine.saving = saving;
  return saving;
}
function end(machine: Machine) {
  machine.worker.terminate(); machine.release();
  for (const { reject } of machine.waiting.values()) reject(new Error('Linux Lab stopped.'));
}
/** The window has closed. Keep what changed since the last time, then let go of the machine. */
function closeMachine(machine: Machine) {
  if (!machine.dirty && !machine.saving) { end(machine); return; }
  const finished = (async () => {
    await machine.saving?.catch(() => undefined);
    if (machine.dirty) await keep(machine, true).catch(cause => { lost.set(machine.user, reason(cause)); });
  })().finally(() => { end(machine); if (closing.get(machine.user) === finished) closing.delete(machine.user); });
  closing.set(machine.user, finished);
}

export default function LinuxLab({ system, windowId, args }: AppViewProps) {
  const [phase, setPhase] = useState<Phase>('stopped');
  const [user, setUser] = useState('');
  const [image, setImage] = useState<LabManifest>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [prompt, setPrompt] = useState(false);
  /** Counts changes worth keeping, so that each one restarts the wait before saving. */
  const [changes, setChanges] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null), fit = useRef<FitAddon | null>(null);
  const machine = useRef<Machine | null>(null);
  const epoch = useRef(0);
  /** The prompt holds only a command that TuxOS typed, so a newer one may replace it. */
  const typed = useRef(false);
  const startupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autostarted = useRef(false);

  /** Lets go of the machine; its latest changes are kept unless it is being replaced. */
  function leave(discard = false) {
    epoch.current++; typed.current = false;
    clearTimeout(startupTimer.current);
    const leaving = machine.current; machine.current = null;
    if (leaving) { if (discard) end(leaving); else closeMachine(leaving); }
  }
  function stopped(message: string) { leave(true); setPhase('stopped'); setPrompt(false); setStatus(''); setError(message); }
  useEffect(() => {
    let active = true;
    void system.user().then(name => { if (active) setUser(name); });
    return () => { active = false; leave(); terminal.current?.dispose(); terminal.current = null; };
  }, [system]);

  function send(message: WorkerInput, transfer: Transferable[] = []) { machine.current?.worker.postMessage(message, transfer); }
  function changed() { if (machine.current) machine.current.dirty = true; setChanges(count => count + 1); }
  function size() {
    const fitting = fit.current?.proposeDimensions();
    return { cols: Math.max(20, fitting?.cols || 80), rows: Math.max(5, fitting?.rows || 24) };
  }
  async function start() {
    if (!user || machine.current) return;
    const ticket = ++epoch.current;
    setPhase('starting'); setError(''); setPrompt(false); setStatus('Starting…');
    let unlock: (() => void) | undefined;
    try {
      if (!navigator.locks || !globalThis.Worker || !globalThis.CompressionStream) throw new Error('Linux Lab needs a secure browser with Web Workers, Web Locks and compression support.');
      if (closing.has(user)) { setStatus('Keeping your last changes…'); await closing.get(user); }
      if (epoch.current !== ticket) return;
      unlock = await acquireLockSoon(user);
      const record = await readSave(user);
      let source: LabManifest;
      if (record) source = validateManifest(record.manifest);
      else {
        const response = await fetch('/linux-lab/manifest.json', { cache: 'no-cache' });
        if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
          console.error('Linux Lab: no image. Build it with npm run linux-lab:build.');
          throw new Error('Linux Lab isn’t available on this server right now. The rest of TuxOS works as usual.');
        }
        source = validateManifest(await response.json());
      }
      if (epoch.current !== ticket) { unlock(); return; }
      terminal.current?.dispose();
      const term = new Terminal({ fontSize: 14, fontFamily: '"JetBrains Mono", "Ubuntu Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace', cursorBlink: true, screenReaderMode: true, disableStdin: true,
        theme: { background: '#0d1117', foreground: '#e6edf3', cursor: '#e6edf3', selectionBackground: '#30363d' }, scrollback: 2000 });
      const fitting = new FitAddon();
      term.loadAddon(fitting); terminal.current = term; fit.current = fitting;
      term.open(host.current!);
      const first = size(); term.resize(first.cols, first.rows);
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      const running: Machine = { worker, user, image: source.ready && !record ? readyImage(source) : source, release: unlock,
        dirty: false, savedAt: 0, savedBytes: record?.data.byteLength ?? 0, request: 0, waiting: new Map() };
      machine.current = running; setImage(running.image);
      const watchStartup = () => {
        clearTimeout(startupTimer.current);
        startupTimer.current = setTimeout(() => { if (epoch.current === ticket) stopped('Linux did not reach its shell within 90 seconds. Try again with fewer other tabs open.'); }, 90_000);
      };
      const opened = () => { clearTimeout(startupTimer.current); term.options.disableStdin = false; setPhase('running'); setStatus(''); term.focus(); };
      let welcome = !record;
      term.onData(text => {
        if (machine.current !== running) return;
        if (!isTerminalReply(text)) { typed.current = false; changed(); setPrompt(false); }
        send({ type: 'input', text });
      });
      worker.onmessage = (event: MessageEvent<WorkerOutput>) => {
        const message = event.data;
        // Saving goes on after the window has closed; everything else is for the window.
        if (message.type === 'saved') { running.waiting.get(message.request)?.resolve(message.bytes); return; }
        if (message.type === 'error' && message.request !== undefined) { running.waiting.get(message.request)?.reject(new Error(message.message)); return; }
        if (epoch.current !== ticket) return;
        switch (message.type) {
          case 'output':
            if (welcome && running.image.sudoAuth !== 'password') term.write('This is real Debian Linux, running in your browser. Break it if you like.\r\nTry \x1b[1msudo apt install cowsay\x1b[0m, or pick something under Programs.\r\n\r\n');
            welcome = false; term.write(message.bytes); break;
          case 'resized': term.resize(message.cols, message.rows); break;
          case 'progress': watchStartup(); setStatus(`Fetching Linux… ${Math.round(message.loaded / message.total * 100)}%`); break;
          case 'cold': watchStartup(); running.image = source; setImage(source); setStatus('Starting Linux from the beginning. This takes about half a minute.'); break;
          case 'password-setup': opened(); setStatus('Choose a separate Linux password. Nothing appears while you type.'); changed(); break;
          case 'prompt': setPrompt(message.value); if (message.value) opened(); break;
          case 'logout': void system.dispatch('session.close', { id: windowId }); break;
          case 'error': stopped(message.message); break;
        }
      };
      worker.onerror = event => {
        for (const { reject } of running.waiting.values()) reject(new Error('Linux stopped unexpectedly, so your latest changes were not kept.'));
        if (epoch.current === ticket) stopped(event.message || 'Linux stopped unexpectedly.');
      };
      watchStartup();
      const state = record?.data;
      send({ type: 'start', manifest: source, origin: location.origin, state, size: first }, state ? [state] : []);
      const missed = lost.get(user); lost.delete(user);
      if (missed) setError(missed);
    } catch (cause) {
      if (!machine.current) unlock?.();
      if (epoch.current === ticket) stopped(reason(cause));
    }
  }

  // Opening the app is asking for Linux: start straight away, unless the visitor is saving data.
  useEffect(() => {
    if (!user || autostarted.current || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    autostarted.current = true;
    void start();
  }, [user]);

  // Keep the machine a moment after each command, and at once when the page is hidden or left.
  useEffect(() => {
    if (phase !== 'running' || !prompt) return;
    const save = () => {
      const running = machine.current;
      if (!running?.dirty || running.saving) return;
      void keep(running).then(() => { if (machine.current === running) setError(''); }, cause => { if (machine.current === running) setError(reason(cause)); })
        .finally(() => { if (machine.current === running) setChanges(count => count + 1); });
    };
    const hidden = () => { if (document.visibilityState === 'hidden') save(); };
    document.addEventListener('visibilitychange', hidden);
    const running = machine.current;
    // A big machine takes longer to write, so it is written less often.
    const wait = Math.max(SAVE_AFTER, (running?.savedAt ?? 0) + Math.max(SAVE_EVERY, (running?.savedBytes ?? 0) / MIB * 1000) - Date.now());
    const timer = running?.dirty ? setTimeout(save, wait) : undefined;
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', hidden); };
  }, [phase, prompt, changes]);

  // Linux is told the window's size at the next prompt, and the terminal follows once it knows.
  useEffect(() => {
    if (phase !== 'running' || typeof ResizeObserver === 'undefined' || !host.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (host.current?.clientWidth) send({ type: 'resize', ...size() }); }, 200); });
    observer.observe(host.current);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [phase]);

  // Another app can hand over a command. It is typed in but never run: the visitor presses Enter.
  const handedOver = args?.run;
  useEffect(() => { if (handedOver && user && phase === 'stopped' && autostarted.current) void start(); }, [handedOver, user]);
  useEffect(() => {
    if (!handedOver || phase !== 'running') return;
    if (!prompt && !typed.current) { setStatus('Your command will be typed in when the current one finishes.'); return; }
    void system.dispatch<string | undefined>('session.consumeLaunch', { id: windowId }).then(result => {
      if (!result.ok || !result.value || !machine.current) return;
      send({ type: 'input', text: `${typed.current ? '\x15' : ''}${result.value.replace(/[\x00-\x1f\x7f]+/g, ' ')}` });
      typed.current = true; setPrompt(false); setStatus('Your command is typed in. Press Enter to run it on real Linux.');
      terminal.current?.focus();
    });
  }, [handedOver, phase, prompt]);

  function run(command: string) {
    typed.current = false; setStatus(''); setPrompt(false);
    changed(); send({ type: 'input', text: `${command}\r` }); terminal.current?.focus();
  }
  async function download() {
    try {
      const running = machine.current;
      if (running) { await running.saving?.catch(() => undefined); if (running.dirty && prompt) await keep(running); }
      const record = await readSave(user);
      if (!record) { setStatus('There is nothing to download yet. Run a command first.'); return; }
      const url = URL.createObjectURL(exportSave(record)), link = document.createElement('a');
      link.href = url; link.download = `tuxos-linux-${user}.tuxlab`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Downloaded a copy (${pretty(record.data.byteLength)}). Keep it private.`);
    } catch (cause) { setError(reason(cause)); }
  }
  /** Puts another machine in this one's place, then starts it. */
  async function replace(operation: () => Promise<void>) {
    setError(''); setStatus('Working…');
    let unlock: (() => void) | undefined;
    try {
      const running = machine.current;
      if (running) { await running.saving?.catch(() => undefined); leave(true); setPhase('stopped'); }
      else await closing.get(user);
      unlock = await acquireLockSoon(user);
      await operation(); unlock(); unlock = undefined;
      void start();
    } catch (cause) { unlock?.(); setStatus(''); setError(reason(cause)); }
  }
  const older = image && (image.id.startsWith('alpine-') || !image.loginUser);
  return <div className="linux-lab" data-state={phase === 'running' ? prompt ? 'ready' : 'busy' : phase}>
    <LabMenu status={status || (older ? 'An older kind of machine. “Start over” gives you today’s Debian.' : 'Real Linux')} ready={prompt && phase === 'running'} idle={phase !== 'starting'} user={user}
      root={!image?.loginUser} online={image?.network === 'packages'} run={run} download={() => void download()}
      restore={file => void replace(async () => writeSave(await importSave(file, user)))} startOver={() => void replace(() => deleteSave(user))} />
    {error && <div className="lab-error" role="alert"><span>{error}</span>{phase === 'running' && <button aria-label="Dismiss" onClick={() => setError('')}>×</button>}</div>}
    {phase === 'stopped' && user && <p className="lab-start"><button onClick={() => void start()}>{error ? 'Try again' : 'Start Linux'}</button></p>}
    <div className="lab-terminal" ref={host} role="group" aria-label="Real Linux terminal" />
  </div>;
}

/** A lock that was let go a moment ago can take an instant to become free. */
async function acquireLockSoon(user: string): Promise<() => void> {
  for (let attempt = 0; ; attempt++) {
    try { return await acquireProfileLock(user); }
    catch (cause) { if (attempt === 5) throw cause; await new Promise(resolve => setTimeout(resolve, 100)); }
  }
}
