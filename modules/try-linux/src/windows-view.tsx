import { useMemo, useState } from 'react';
import type { AppViewProps } from '@tuxos/system';
import { checkMachine, findPrograms, GAMES, PLACES, VERDICTS, type Verdict } from './windows-data';
import './guide.css';
import './windows.css';

const TABS = [['apps', 'My apps'], ['games', 'My games'], ['places', 'Where is everything?'], ['computer', 'My computer'], ['next', 'Make the switch']] as const;
type Tab = typeof TABS[number][0];
const Badge = ({ verdict }: { verdict: Verdict }) => <span className={`verdict ${verdict}`}>{VERDICTS[verdict]}</span>;
const Link = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;

function graphicsName(): string | undefined {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return undefined;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /intel|amd|radeon|nvidia|geforce|quadro/i.test(name) ? name : undefined;
  } catch { return undefined; }
}

export default function FromWindows({ system }: AppViewProps) {
  const [tab, setTab] = useState<Tab>('apps');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const checks = useMemo(() => tab === 'computer' ? checkMachine({
    cores: navigator.hardwareConcurrency, memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory, graphics: graphicsName(), platform: navigator.userAgent,
  }) : [], [tab]);
  const open = (id: string) => void system.openApp(id).then(result => setError(result.ok ? '' : result.error.message));
  const programs = findPrograms(query);
  return <div className="linux-guide from-windows">
    <h1>Coming from Windows?</h1>
    <p className="lead">What carries over, what doesn’t, and what to use instead. No sales pitch.</p>
    <nav aria-label="Topics">{TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}</nav>
    {error && <p role="alert">{error}</p>}
    {tab === 'apps' && <section><input type="search" aria-label="Search for a program" placeholder="Which program do you need? Try Photoshop" value={query} onChange={event => setQuery(event.target.value)} />
      <ul className="programs">{programs.map(program => <li key={program.name}><h2>{program.name}</h2><Badge verdict={program.verdict} /><p>{program.answer}</p>{program.app && <button onClick={() => open(program.app!)}>Try it here</button>}</li>)}</ul>
      {!programs.length && <p>Not on this list. Search the web for “{query} Linux”, or look on <Link href="https://alternativeto.net/platform/linux/">AlternativeTo</Link>. If it has a website version, that will work.</p>}</section>}
    {tab === 'games' && <section><p>Gaming on Linux went from a joke to normal. The exception is competitive games whose anti-cheat blocks Linux: if one of those is your main game, keep Windows for it.</p>
      <ul className="programs">{GAMES.map(game => <li key={game.name}><h2>{game.name}</h2><Badge verdict={game.verdict} /><p>{game.note}</p></li>)}</ul>
      <p>Check your own library before switching: <Link href="https://www.protondb.com/">ProtonDB</Link> has player reports for Steam games, and <Link href="https://areweanticheatyet.com/">Are We Anti-Cheat Yet?</Link> tracks online games.</p></section>}
    {tab === 'places' && <section><table><thead><tr><th>On Windows</th><th>On Linux</th><th><span className="visually-hidden">Try</span></th></tr></thead><tbody>{PLACES.map(place => <tr key={place.windows}><th scope="row">{place.windows}</th><td>{place.linux}</td><td>{place.app && <button onClick={() => open(place.app!)}>Show me</button>}</td></tr>)}</tbody></table></section>}
    {tab === 'computer' && <section><p>A quick look at what your browser reveals. This is not sent anywhere.</p>
      <ul className="programs">{checks.map(check => <li key={check.title}><h2>{check.title}</h2><span className={`verdict ${check.state === 'good' ? 'works' : check.state === 'look' ? 'alternative' : 'unknown'}`}>{{ good: 'Looks good', look: 'Take a look', unknown: 'Can’t tell' }[check.state]}</span><p>{check.text}</p></li>)}</ul></section>}
    {tab === 'next' && <section><ol className="steps">
      <li><h2>Get comfortable here</h2><p>Use this desktop for a while. Nothing can break. Linux Lab runs real Debian programs if you want the true command line.</p><button onClick={() => open('linux-lab')}>Open Linux Lab</button></li>
      <li><h2>Pick a distribution</h2><p>Four questions, one starting suggestion. For most people coming from Windows it is Linux Mint.</p><button className="guide-primary" onClick={() => open('try-linux')}>Find my distro</button></li>
      <li><h2>Try it from a USB stick</h2><p>A live USB runs Linux on your own computer without installing it. Check Wi-Fi, sound and sleep.</p></li>
      <li><h2>Back up, then install</h2><p>Copy your files to another drive first. You can keep Windows and choose at start-up, or replace it. Replacing it erases the disk.</p></li>
    </ol></section>}
    <p className="guide-reviewed">Reviewed 23 December 2026. App and game support changes; the linked sites are kept current.</p>
  </div>;
}
