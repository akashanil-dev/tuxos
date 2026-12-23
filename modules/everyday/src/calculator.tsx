import { useState } from 'react';
import type { AppViewProps } from '@tuxos/system';
import { evaluate, formatNumber } from './formula';
import './everyday.css';

const KEYS = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '%', '='];
const NAMES: Record<string, string> = { C: 'Clear', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '=': 'Equals', '%': 'Percent', '.': 'Decimal point' };

export default function Calculator(_: AppViewProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<{ sum: string; result: string }[]>([]);
  const [error, setError] = useState('');
  /** After "=", a digit starts a new sum but an operator continues from the result. */
  const [done, setDone] = useState(false);

  const equals = () => {
    if (!input.trim()) return;
    try {
      const result = formatNumber(evaluate(input));
      setHistory(items => [...items, { sum: input, result }].slice(-20));
      setInput(result); setDone(true); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const press = (key: string) => {
    setError('');
    if (key === '=') return equals();
    if (key === 'C') { setInput(''); setDone(false); return; }
    setInput(value => done && /[\d.(]/.test(key) ? key : value + key);
    setDone(false);
  };
  return <div className="calculator">
    <ol className="calc-history" aria-label="Previous sums">{history.map((item, index) => <li key={index}><button title="Use this result" onClick={() => { setInput(item.result); setDone(true); }}>{item.sum} = <strong>{item.result}</strong></button></li>)}</ol>
    <form onSubmit={event => { event.preventDefault(); equals(); }}>
      <input aria-label="Calculation" autoFocus autoComplete="off" inputMode="decimal" placeholder="0" value={input}
        onChange={event => { setInput(event.target.value); setDone(false); setError(''); }} />
    </form>
    <p className="calc-error" role="alert">{error}</p>
    <div className="calc-keys">{KEYS.map(key => <button key={key} aria-label={NAMES[key]} className={key === '=' ? 'equals' : /\d|\./.test(key) ? '' : 'operator'} onClick={() => press(key)}>{key}</button>)}</div>
  </div>;
}
