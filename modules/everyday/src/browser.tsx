import { useState } from 'react';
import type { AppViewProps } from '@tuxos/system';
import { destination } from './address';
import './everyday.css';

const BOOKMARKS = [
  { name: 'Wikipedia', about: 'The free encyclopedia', url: 'https://en.m.wikipedia.org/wiki/Main_Page', icon: 'W' },
  { name: 'What is Linux?', about: 'The story so far, on Wikipedia', url: 'https://en.m.wikipedia.org/wiki/Linux', icon: '🐧' },
  { name: 'World map', about: 'OpenStreetMap', url: 'https://www.openstreetmap.org/export/embed.html?bbox=-25,30,45,65&layer=mapnik', icon: '🗺' },
  { name: 'Travel guide', about: 'Wikivoyage', url: 'https://en.m.wikivoyage.org/wiki/Main_Page', icon: '✈' },
];

export default function Browser({ system }: AppViewProps) {
  const [history, setHistory] = useState(['']);
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState('');
  const [reload, setReload] = useState(0);
  const here = history[at]!;
  const page = destination(here);
  const go = (next: string) => {
    const target = destination(next), url = target.kind === 'home' ? '' : target.url;
    setHistory([...history.slice(0, at + 1), url]); setAt(at + 1); setTyped(url);
  };
  const step = (by: number) => { setAt(at + by); setTyped(history[at + by]!); };
  return <div className="web-browser">
    <header className="app-toolbar">
      <button aria-label="Back" disabled={!at} onClick={() => step(-1)}>←</button>
      <button aria-label="Forward" disabled={at === history.length - 1} onClick={() => step(1)}>→</button>
      <button aria-label="Reload" disabled={page.kind !== 'page'} onClick={() => setReload(count => count + 1)}>↻</button>
      <button aria-label="Home" onClick={() => go('')}>⌂</button>
      <form onSubmit={event => { event.preventDefault(); go(typed); }}><input aria-label="Address or search" placeholder="Search Wikipedia or type an address" spellCheck={false} value={typed} onFocus={event => event.target.select()} onChange={event => setTyped(event.target.value)} /></form>
      {page.kind === 'page' && <a href={page.url} target="_blank" rel="noopener noreferrer" title="Open in a real browser tab">↗</a>}
    </header>
    {page.kind === 'page' && <iframe key={`${at}-${reload}`} src={page.url} title="Web page" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" />}
    {page.kind === 'external' && <section className="browser-page"><h1>{new URL(page.url).hostname}</h1>
      <p>Most big websites refuse to be shown inside another page, which protects you from fake login screens. TuxOS itself runs inside a web page, so this one has to open in a tab of its own.</p>
      <p><a className="primary" href={page.url} target="_blank" rel="noopener noreferrer">Open {new URL(page.url).hostname} in a new tab ↗</a></p>
      <p>On an installed Linux you would just use Firefox, Chrome, Brave or Edge. All four have official Linux versions.</p></section>}
    {page.kind === 'home' && <section className="browser-page"><h1>Where to?</h1>
      <div className="bookmarks">{BOOKMARKS.map(item => <button key={item.name} onClick={() => go(item.url)}><i aria-hidden="true">{item.icon}</i><strong>{item.name}</strong><small>{item.about}</small></button>)}</div>
      <p>This is a simple browser for the TuxOS desktop. On an installed Linux you get the real Firefox or Chrome, with your bookmarks, passwords and extensions synced. <button className="link" onClick={() => void system.openApp('from-windows')}>See what else carries over</button></p></section>}
  </div>;
}
