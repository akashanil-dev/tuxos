import { useEffect, useRef, useState } from 'react';
import type { AppViewProps, SystemClient } from '@tuxos/system';
import { cellText, fromCsv, toCsv } from './formula';
import { cleanHtml } from './rich-text';
import './everyday.css';

type Kind = 'document' | 'sheet';
const EXTENSION: Record<Kind, string> = { document: 'html', sheet: 'csv' };
const SAMPLE_SHEET = [['Trip budget', 'Price', 'How many', 'Total'], ['Train', '45', '2', '=B2*C2'], ['Hotel', '80', '3', '=B3*C3'], ['Food', '25', '6', '=B4*C4'], [], ['Total', '', '', '=SUM(D2:D4)']];
const SAMPLE_DOCUMENT = '<h1>Hello from Linux</h1><p>Type here. Make text <b>bold</b>, add a heading or a list, then press Save. Your document goes into the Documents folder, where the Files app and the terminal can both see it.</p>';

export default function Office({ system, args, windowId, setCloseGuard }: AppViewProps) {
  const [kind, setKind] = useState<Kind | null>(() => args?.path?.endsWith('.csv') ? 'sheet' : args?.path ? 'document' : null);
  const [content, setContent] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [folder, setFolder] = useState('');
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);
  /** The file this window opened or saved; saving under another existing name asks first. */
  const [path, setPath] = useState(args?.path ?? '');
  const current = useRef<() => string>(() => '');

  useEffect(() => {
    let active = true;
    void system.user().then(async user => {
      const documents = `/home/${user}/Documents`;
      const list = await system.dispatch<{ name: string; kind: string }[]>('fs.list', { path: documents });
      if (!active) return;
      setFolder(documents);
      setRecent(list.ok ? list.value.filter(item => item.kind === 'file' && /\.(html|csv)$/.test(item.name)).map(item => item.name) : []);
    });
    return () => { active = false; };
  }, [system, kind]);
  useEffect(() => { if (args?.path) void open(args.path); }, [system]);
  useEffect(() => {
    setCloseGuard?.(() => !dirty || globalThis.confirm('Close without saving your changes?'));
    return () => setCloseGuard?.(null);
  }, [dirty, setCloseGuard]);

  async function open(target: string) {
    const result = await system.dispatch<string>('fs.read', { path: target });
    if (!result.ok) { setKind(null); setNotice(`Couldn’t open that file: ${result.error.message}`); return; }
    setKind(target.endsWith('.csv') ? 'sheet' : 'document');
    setName(target.split('/').at(-1)!.replace(/\.\w+$/, ''));
    setContent(result.value); setPath(target); setNotice(''); setDirty(false);
  }
  const create = (next: Kind) => {
    setKind(next); setPath(''); setNotice(''); setDirty(false);
    setName(next === 'sheet' ? 'Trip budget' : 'My document');
    setContent(next === 'sheet' ? toCsv(SAMPLE_SHEET) : SAMPLE_DOCUMENT);
  };
  async function save() {
    const file = name.trim();
    if (!kind || !file || file.includes('/')) { setNotice('Give your file a name without “/”.'); return; }
    const target = `${path ? path.slice(0, path.lastIndexOf('/')) : folder}/${file}.${EXTENSION[kind]}`;
    if (target !== path && (await system.dispatch('fs.stat', { path: target })).ok && !globalThis.confirm(`Replace “${file}.${EXTENSION[kind]}”?`)) return;
    if (!path) await system.dispatch('fs.mkdir', { path: folder, parents: true });
    const result = await system.dispatch('fs.write', { path: target, content: current.current() });
    if (!result.ok) { setNotice(`Couldn’t save: ${result.error.message}`); return; }
    setPath(target); setDirty(false); setNotice(`Saved to ${target}`);
    void system.dispatch('session.setArgs', { id: windowId, args: { path: target } });
  }

  if (!kind || content === null) return <div className="office-start"><h1>What are you making?</h1>
    <div className="office-new"><button onClick={() => create('document')}><i aria-hidden="true">¶</i><strong>Document</strong><small>Letters, essays, notes</small></button><button onClick={() => create('sheet')}><i aria-hidden="true">▦</i><strong>Spreadsheet</strong><small>Lists, budgets, sums</small></button></div>
    {notice && <p role="alert">{notice}</p>}
    {recent.length > 0 && <><h2>In your Documents</h2><ul>{recent.map(item => <li key={item}><button onClick={() => void open(`${folder}/${item}`)}>{item}</button></li>)}</ul></>}
    <p className="app-footnote">A small taste of office work on Linux. The real thing is LibreOffice: free, installed by default on many distributions, and able to open and save Word, Excel and PowerPoint files.</p></div>;

  return <div className="office" onKeyDown={event => { if (event.ctrlKey && !event.altKey && event.key.toLowerCase() === 's') { event.preventDefault(); void save(); } }}>
    <header className="app-toolbar"><button onClick={() => { if (!dirty || globalThis.confirm('Leave without saving your changes?')) { setKind(null); setContent(null); setDirty(false); setNotice(''); } }}>← Files</button>
      <input aria-label="File name" value={name} onChange={event => { setName(event.target.value); setDirty(true); }} /><small>.{EXTENSION[kind]}</small><span className="spacer" /><button className="primary" onClick={() => void save()}>Save</button></header>
    {kind === 'document' ? <Writer key={path || 'new'} html={content} current={current} onEdit={() => setDirty(true)} /> : <Sheet key={path || 'new'} csv={content} current={current} onEdit={() => setDirty(true)} />}
    <footer className="app-footnote" role="status">{notice || (dirty ? 'Unsaved changes' : 'Ctrl+S saves')}</footer>
  </div>;
}

interface EditorProps { current: React.RefObject<() => string>; onEdit(): void }
const FORMATS: [label: string, title: string, command: string, value?: string][] = [['B', 'Bold', 'bold'], ['I', 'Italic', 'italic'], ['U', 'Underline', 'underline'], ['H', 'Heading', 'formatBlock', 'H1'], ['¶', 'Normal text', 'formatBlock', 'P'], ['•', 'Bulleted list', 'insertUnorderedList'], ['1.', 'Numbered list', 'insertOrderedList']];

function Writer({ html, current, onEdit }: EditorProps & { html: string }) {
  const page = useRef<HTMLDivElement>(null);
  const [initial] = useState(() => ({ __html: cleanHtml(html) }));
  const [words, setWords] = useState(0);
  const count = () => setWords((page.current?.textContent ?? '').split(/\s+/).filter(Boolean).length);
  useEffect(() => {
    current.current = () => cleanHtml(page.current?.innerHTML ?? '');
    count();
  }, [current]);
  return <><div className="office-formats" role="toolbar" aria-label="Formatting">{FORMATS.map(([label, title, command, value]) =>
    <button key={title} title={title} aria-label={title} onMouseDown={event => event.preventDefault()} onClick={() => { page.current?.focus(); document.execCommand(command, false, value); onEdit(); }}>{label}</button>)}<small>{words} words</small></div>
    <div className="office-paper"><div ref={page} contentEditable role="textbox" aria-multiline="true" aria-label="Document" suppressContentEditableWarning dangerouslySetInnerHTML={initial}
      onInput={() => { onEdit(); count(); }}
      onPaste={event => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); }} /></div></>;
}

const COLUMNS = 8, ROWS = 24;
function Sheet({ csv, current, onEdit }: EditorProps & { csv: string }) {
  const [cells, setCells] = useState(() => fromCsv(csv));
  const [at, setAt] = useState({ column: 0, row: 0 });
  const [editing, setEditing] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const columns = Math.min(26, Math.max(COLUMNS, ...cells.map(row => row.length))), rows = Math.max(ROWS, cells.length);
  const read = (column: number, row: number) => cells[row]?.[column] ?? '';
  current.current = () => toCsv(cells);
  const write = (value: string) => {
    setCells(all => { const next = all.map(row => [...row]); while (next.length <= at.row) next.push([]); const row = next[at.row]!; while (row.length <= at.column) row.push(''); row[at.column] = value; return next; });
    onEdit();
  };
  const move = (column: number, row: number) => {
    const next = { column: Math.min(columns - 1, Math.max(0, column)), row: Math.min(rows - 1, Math.max(0, row)) };
    setEditing(false); setAt(next);
    table.current?.querySelector<HTMLElement>(`[data-cell="${next.column},${next.row}"]`)?.focus();
  };
  const onKey = (event: React.KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const { column, row } = at;
    if (event.key === 'Enter') { event.preventDefault(); move(column, row + 1); }
    else if (event.key === 'Tab' && (editing || column < columns - 1) && !event.shiftKey) { event.preventDefault(); move(column + 1, row); }
    else if (editing) { if (event.key === 'Escape') move(column, row); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); move(column, row - 1); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); move(column, row + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); move(column - 1, row); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); move(column + 1, row); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); write(''); }
    else if (event.key === 'F2') setEditing(true);
    else if (event.key.length === 1) { event.preventDefault(); write(event.key); setEditing(true); }
  };
  return <><label className="office-formula"><strong>{String.fromCharCode(65 + at.column)}{at.row + 1}</strong><input aria-label="Cell contents" placeholder="Text, a number, or a formula like =SUM(D2:D4)" value={read(at.column, at.row)} onChange={event => write(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') move(at.column, at.row + 1); }} /></label>
    <div className="office-sheet"><table ref={table} onKeyDown={onKey}><thead><tr><th />{Array.from({ length: columns }, (_, column) => <th key={column} scope="col">{String.fromCharCode(65 + column)}</th>)}</tr></thead>
      <tbody>{Array.from({ length: rows }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>{Array.from({ length: columns }, (_, column) => {
        const selected = at.column === column && at.row === row, text = cellText(read, column, row);
        return <td key={column} data-cell={`${column},${row}`} tabIndex={selected ? 0 : -1} className={`${selected ? 'selected' : ''} ${text && !Number.isNaN(Number(text)) ? 'number' : ''}`}
          onFocus={() => { if (!selected) { setEditing(false); setAt({ column, row }); } }} onDoubleClick={() => setEditing(true)}>
          {selected && editing ? <input autoFocus aria-label="Edit cell" value={read(column, row)} onChange={event => write(event.target.value)} /> : text}</td>;
      })}</tr>)}</tbody></table></div></>;
}
