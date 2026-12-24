import { VasuGuide } from './VasuGuide';
import type { AiStatus, SystemClient } from '@tuxos/system';
import type { Transport } from '@tuxos/tutor';
import { useEffect, useRef, useState } from 'react';
import type { GuideAnswer, GuideContext } from './guide';
import { readScreen } from './read-screen';
import { PointerOverlay } from './PointerOverlay';
import { Penguin } from './Penguin';
import { SudoDialog } from './SudoDialog';
import { useStuckNudge } from './useStuckNudge';
import { useTutor, type CursorState, type Entry } from './useTutor';
import { hasMetVasu, rememberMetVasu, VasuIntro } from './VasuIntro';

/** Kept out of the startup download. A failed load is tried again with the next question. */
const loadGuide = () => import('./guide');

export function TutorPanel({ system, transport, verifySudo = null, onIntroduced }: {
  /** The first-visit introduction was closed. */
  onIntroduced?(): void;
  system: SystemClient;
  transport: Transport;
  /** Checks the signed-in account's password; null for guests. */
  verifySudo?: ((password: string) => Promise<boolean>) | null;
}) {
  const tutor = useTutor(system, transport);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const { nudge, dismiss } = useStuckNudge(system);
  const log = useRef<HTMLOListElement>(null);
  const [user, setUser] = useState('');
  const [intro, setIntro] = useState(false);
  const [guide, setGuide] = useState(false);
  const ai = useAiStatus(system);
  const aiOn = ai?.enabled ?? true;
  // Without AI, Vasu answers from his offline guide; that conversation is kept apart from the AI one.
  const [offline, setOffline] = useState<Entry[]>([]);
  const entries = aiOn ? tutor.entries : offline;
  const [titles, setTitles] = useState<Record<string, string>>({});

  // First-visit guidance is local and available regardless of AI configuration.
  useEffect(() => {
    let active = true;
    void system.user().then((name) => {
      if (!active) return;
      setUser(name);
      if (!hasMetVasu(name)) setTimeout(() => { if (active) setIntro(true); }, 1200);
    });
    return () => { active = false; };
  }, [system, aiOn]);
  const closeIntro = () => {
    setIntro(false);
    rememberMetVasu(user);
    onIntroduced?.();
  };


  useEffect(() => {
    const list = log.current;
    if (!list) return;
    // An offline answer arrives whole, so show it from its question; an AI one grows, so follow its end.
    const asked = aiOn ? undefined : [...list.querySelectorAll<HTMLElement>('.tutor-message.user')].at(-1);
    if (asked) list.scrollTop += asked.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
    else list.lastElementChild?.scrollIntoView?.({ block: 'end' });
  }, [entries.length, tutor.busy, aiOn, open]);

  useEffect(() => { if (open && !aiOn) void loadGuide().catch(() => undefined); }, [open, aiOn]);

  // Escape takes back control. Only a real key press counts: Vasu's own key presses are synthetic.
  const { busy, stop } = tutor;
  useEffect(() => {
    if (!busy) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && event.isTrusted) stop(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, stop]);

  const ask = async (question: string) => {
    setOpen(true);
    dismiss();
    if (aiOn) {
      tutor.ask(question);
      return;
    }
    const apps = await system.apps();
    setTitles(Object.fromEntries(apps.map(({ id, title }) => [id, title])));
    const context: GuideContext = { screen: readScreen(), apps };
    if (/\b(quest|adventure|hint|what next|next step)\b/i.test(question)) {
      const result = await system.dispatch<{ lesson: { active?: { lesson: { title: string }; step: { task: string; hints: string[] } } }; progress: { done: Record<string, number> } }>('learn-adventure.status', {});
      if (result.ok) { const active = result.value.lesson.active; if (active) context.adventure = { title: active.lesson.title, ...active.step }; context.adventureComplete = Object.keys(result.value.progress.done).length >= 10; }
    }
    await reply(question, (guide) => guide.guideAnswer(question, system.commands?.() ?? [], system.tutor().recentEvents(50), context));
  };
  const reply = async (question: string, find: (guide: typeof import('./guide')) => GuideAnswer | undefined) => {
    const answer = await loadGuide().then(find).catch(() => undefined)
      ?? { text: 'I could not load my guide. Check your connection and ask again; if TuxOS was just updated, reload the page.' };
    setOffline((entries) => [...entries.slice(-58), { kind: 'message', role: 'user', text: question }, { kind: 'message', role: 'assistant', ...answer }]);
  };

  return <>
    <PointerOverlay pointer={tutor.pointer} onDone={tutor.clearPointer} />
    <VasuCursor cursor={tutor.cursor} />
    {tutor.busy && <div className="vasu-control" role="status">
      <span className="vasu-control-dot" />
      <span>{tutor.acting ? 'Vasu is using the computer' : 'Vasu is thinking…'}</span>
      <button onClick={tutor.stop}>Stop <kbd>Esc</kbd></button>
    </div>}
    {tutor.sudoRequest && <SudoDialog system={system} request={tutor.sudoRequest} verify={verifySudo} />}
    {open && <section className="tutor-panel" aria-label="Vasu, your Linux tutor">
      <header>
        <strong>Vasu</strong>
        <span>your Linux teacher</span>
        {tutor.hasSudo && <button
          className="tutor-sudo"
          title="Vasu can use sudo. Click to take it back."
          onClick={tutor.revokeSudo}
        >sudo · Revoke</button>}
        <button aria-label="Close tutor" onClick={() => setOpen(false)}>×</button>
      </header>
      <nav className="tutor-toolbar" aria-label="Vasu help">
        <button className="tutor-about" title="What can Vasu do?" onClick={() => { setOpen(false); setIntro(true); }}>Getting started</button>
        <button className="tutor-about" onClick={() => { setOpen(false); setIntro(false); setGuide(true); }}>Adventure hint</button>
        <button className="tutor-about" onClick={() => { tutor.stop(); void system.dispatch('session.setPreferences', { showVasu: false }); }} title="Show Vasu again in Settings">Hide Vasu</button>
      </nav>
      <ol className="tutor-log" ref={log}>
        {!aiOn && <li className="tutor-hello tutor-no-key">
          Hi! I&apos;m Vasu. {ai?.available === false
            ? 'My AI features are being rebuilt for a better experience, so for now'
            : `AI is ${ai?.on === false ? 'turned off' : 'not set up yet (it needs your AI provider and key)'}, so`}
          {' '}I&apos;m answering from my offline guide: ask me what a command does, how TuxOS and Linux Lab
          work, or what an error means. You can paste the message.
          {ai?.available !== false && <>
            {' '}To chat freely and have me use the computer with you, turn AI on in Settings.
            <button type="button" onClick={() => { setOpen(false); void system.openApp('settings'); }}>Open Settings</button>
          </>}
        </li>}
        {aiOn && !tutor.entries.length && <li className="tutor-hello">
          Hi! I&apos;m Vasu, your Linux teacher. Ask me anything, or ask me to show you how something works.
          I can use this computer too, but you&apos;ll do the learning.
        </li>}
        {entries.map((entry, index) => <EntryView key={index} entry={entry}
          onOpen={(app) => void system.openApp(app)}
          onTopic={({ id, title }) => void reply(title, (guide) => guide.topicAnswer(id))}
          appTitle={(id) => titles[id]} />)}
        {tutor.busy && <li className="tutor-thinking" role="status">Vasu is thinking…</li>}
      </ol>
      <nav className="tutor-shortcuts" aria-label="Vasu shortcuts">
        {!aiOn && <><button onClick={() => void ask('Give me my adventure hint')}>Adventure hint</button><button onClick={() => void ask('Why did my last command fail?')}>Explain error</button><button onClick={() => void ask('Show desktop shortcuts')}>Shortcuts</button></>}
        <button onClick={() => void system.openApp('learn-adventure')}>Adventure</button><button onClick={() => void system.openApp('command-reference')}>Command reference</button><button onClick={() => void system.openApp('files')}>Files</button>
      </nav>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!draft.trim() || tutor.busy) return;
        ask(draft);
        setDraft('');
      }}>
        <input
          aria-label="Ask Vasu"
          placeholder={tutor.busy ? 'Vasu is answering…' : !aiOn ? 'Ask about TuxOS, a command or an error…' : 'Ask about a command, an error, a lesson…'}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" disabled={tutor.busy || !draft.trim()}>Ask</button>
      </form>
    </section>}
    {nudge && !open && <aside className="tutor-nudge" aria-label="Optional command help">
      <p>{nudge.text}</p><button onClick={() => void ask(nudge.question)}>Ask Vasu{!aiOn && ' · offline'}</button><button aria-label="Dismiss Vasu hint" onClick={dismiss}>Dismiss</button>
    </aside>}
    <div
      className="vasu-actor tuxplore-companion"
    >
      {guide && !intro && !open && <VasuGuide system={system} onClose={() => setGuide(false)} />}
      {intro && !open && <VasuIntro
        user={user}
        onClose={closeIntro}
        onChat={() => { closeIntro(); setOpen(true); }}
        onAdventure={() => { closeIntro(); setGuide(true); void system.openApp('learn-adventure'); }}
        onLearn={() => { closeIntro(); void system.openApp('learn-linux'); }}
      />}
      <button
        className={`tutor-puppet ${tutor.busy ? 'busy' : ''} ${tutor.pointer ? 'pointing' : ''}`}
        aria-label={open ? 'Hide Vasu' : 'Ask Vasu, your Linux tutor'}
        aria-expanded={open}
        onClick={() => { if (intro) closeIntro(); setOpen(!open); }}
      >
        <Penguin
          mood={tutor.pointer ? 'pointing' : tutor.busy ? (tutor.acting ? 'acting' : 'thinking') : 'idle'}
        />
      </button>
    </div>
  </>;
}

/** Whether Vasu can use AI: the switch is on and there is a key. Null without a key store (tests, other hosts). */
function useAiStatus(system: SystemClient): AiStatus | null {
  const store = system.ai();
  const [status, setStatus] = useState<AiStatus | null>(() => store?.status() ?? null);
  useEffect(() => {
    setStatus(store?.status() ?? null);
    return store?.onChange(setStatus);
  }, [store]);
  return status;
}

/** Vasu's own pointer: it glides to what he is about to click, and ripples when he clicks. */
function VasuCursor({ cursor }: { cursor: CursorState }) {
  if (!cursor.visible) return null;
  return <div
    className={`vasu-cursor ${cursor.clicking ? 'clicking' : ''}`}
    style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
    aria-hidden="true"
  >
    <svg viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L9.8 21z" /></svg>
    <span>Vasu</span>
  </div>;
}

function EntryView({ entry, onOpen, onTopic, appTitle }: {
  entry: Entry; onOpen(app: string): void; onTopic(topic: { id: string; title: string }): void; appTitle(id: string): string | undefined;
}) {
  if (entry.kind === 'error') return <li className="tutor-error" role="alert">{entry.text}</li>;
  if (entry.kind === 'tool') return <li className="tutor-tool"><ToolSummary entry={entry} /></li>;
  return <li className={`tutor-message ${entry.role}`}><Formatted text={entry.text} />
    {(entry.app || entry.related?.length) && <span className="tutor-next">
      {entry.app && appTitle(entry.app) && <button type="button" className="open" onClick={() => onOpen(entry.app!)}>Open {appTitle(entry.app)}</button>}
      {entry.related?.map((topic) => <button type="button" key={topic.id} onClick={() => onTopic(topic)}>{topic.title}</button>)}
    </span>}
  </li>;
}

/** What the tutor just did, in words a learner understands. Commands show their output like a terminal. */
function ToolSummary({ entry }: { entry: Extract<Entry, { kind: 'tool' }> }) {
  const result = entry.result as { error?: string; exit_code?: number; stdout?: string; stderr?: string };
  const failed = result?.error ? <span className="tutor-tool-error"> — {result.error}</span> : null;
  const arg = (key: string) => String(entry.args[key] ?? '');
  switch (entry.name) {
    case 'type_in_terminal':
      return <>
        <span>⌨ Typed in a terminal</span>
        <pre><code>$ {arg('command')}{'\n'}{result.stdout}{result.stderr}</code></pre>
        {failed}
      </>;
    case 'run_command':
      return <>
        <span>🔍 Checked quietly</span>
        <pre><code>$ {arg('command')}{'\n'}{result.stdout}{result.stderr}</code></pre>
        {failed}
      </>;
    case 'open_app': return <span>🪟 Opened {arg('app')}{failed}</span>;
    case 'point_at': return <span>👉 Pointed at {arg('target').replace(/^(app|window):/, '')}{failed}</span>;
    case 'read_file': return <span>📄 Read <code>{arg('path')}</code>{failed}</span>;
    case 'list_directory': return <span>📁 Looked in <code>{arg('path')}</code>{failed}</span>;
    case 'write_file': return <span>✏️ Wrote <code>{arg('path')}</code>{failed}</span>;
    case 'close_window': return <span>✖ Closed a window{failed}</span>;
    case 'click': return <span>🖱 {entry.args.double_click ? 'Double-clicked' : 'Clicked'} something{failed}</span>;
    case 'type_text': return <span>⌨ Typed <code>{arg('text')}</code>{failed}</span>;
    case 'press_keys': return <span>⌨ Pressed <kbd>{arg('keys')}</kbd>{failed}</span>;
    case 'manage_window': return <span>🪟 {arg('action')} a window{failed}</span>;
    case 'change_appearance': return <span>🎨 Changed the desktop{failed}</span>;
    case 'request_sudo': {
      const granted = (entry.result as { granted?: boolean })?.granted;
      return <span>🔐 Asked for sudo: {granted ? 'you said yes' : 'you said no'}{failed}</span>;
    }
    case 'look_at_screen': return <span>👀 Looked at your screen{failed}</span>;
    case 'recent_activity': return <span>🕘 Checked your recent commands{failed}</span>;
    default: return <span>⚙ {entry.name.replace('__', ': ').replace(/_/g, ' ')}{failed}</span>;
  }
}

/** Just enough Markdown for chat replies: `code`, **bold** and line breaks (kept by CSS). */
function Formatted({ text }: { text: string }) {
  return <>{text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index) => {
    const wrapped = (mark: string) => part.length > mark.length * 2 && part.startsWith(mark) && part.endsWith(mark);
    if (wrapped('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (wrapped('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return <span key={index}>{part}</span>;
  })}</>;
}
