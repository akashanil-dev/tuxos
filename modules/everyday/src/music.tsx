import { useEffect, useRef, useState } from 'react';
import { getVolume, onVolume, setVolume } from '@tuxos/appearance/sound';
import type { AppViewProps } from '@tuxos/system';
import { notesOf, TUNES } from './tunes';
import './everyday.css';

interface Player { context: AudioContext; gain: GainNode; started: number; seconds: number }
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const LENGTHS = TUNES.map(tune => notesOf(tune.melody, tune.bpm).seconds);

export default function MusicPlayer(_: AppViewProps) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [volume, setShownVolume] = useState(getVolume);
  const [error, setError] = useState('');
  const player = useRef<Player | null>(null);
  const tune = TUNES[index]!;

  const close = () => { void player.current?.context.close().catch(() => undefined); player.current = null; };
  const play = (next: number) => {
    close(); setError('');
    try {
      const context = new AudioContext(), gain = context.createGain();
      gain.gain.value = getVolume(); gain.connect(context.destination);
      const { melody, bass, bpm, wave } = TUNES[next]!;
      const started = context.currentTime + 0.08;
      for (const [part, type, level] of [[melody, wave, wave === 'square' ? 0.09 : 0.24], [bass, 'triangle', 0.16]] as const) {
        for (const note of notesOf(part, bpm).notes) {
          const tone = context.createOscillator(), envelope = context.createGain();
          const from = started + note.at, to = from + note.length * 0.95;
          tone.type = type; tone.frequency.value = note.hertz;
          envelope.gain.setValueAtTime(0, from);
          envelope.gain.linearRampToValueAtTime(level, from + 0.015);
          envelope.gain.exponentialRampToValueAtTime(level * 0.35, from + note.length * 0.6);
          envelope.gain.linearRampToValueAtTime(0, to);
          tone.connect(envelope).connect(gain); tone.start(from); tone.stop(to);
        }
      }
      player.current = { context, gain, started, seconds: LENGTHS[next]! };
      setIndex(next); setPosition(0); setPlaying(true);
    } catch { setPlaying(false); setError('This browser could not play sound.'); }
  };
  const toggle = () => {
    const current = player.current;
    if (!current) return play(index);
    void (playing ? current.context.suspend() : current.context.resume());
    setPlaying(!playing);
  };
  useEffect(() => close, []);
  useEffect(() => onVolume(value => { setShownVolume(value); if (player.current) player.current.gain.gain.value = value; }), []);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const current = player.current;
      if (!current) return;
      const at = Math.max(0, current.context.currentTime - current.started);
      if (at >= current.seconds) play((index + 1) % TUNES.length); else setPosition(at);
    }, 250);
    return () => clearInterval(timer);
  }, [playing, index]);

  return <div className={`music ${playing ? 'playing' : ''}`}>
    <div className={`music-art tune-${tune.id}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>
    <h2>{tune.title}</h2><p>{tune.by}</p>
    <progress aria-label="Position in the tune" max={LENGTHS[index]} value={position} />
    <div className="music-time"><span>{clock(position)}</span><span>{clock(LENGTHS[index]!)}</span></div>
    <div className="music-controls">
      <button aria-label="Previous tune" onClick={() => play((index + TUNES.length - 1) % TUNES.length)}>⏮</button>
      <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? '❚❚' : '▶'}</button>
      <button aria-label="Next tune" onClick={() => play((index + 1) % TUNES.length)}>⏭</button>
    </div>
    <label className="music-volume">Volume <input type="range" min="0" max="100" value={Math.round(volume * 100)} onChange={event => setVolume(Number(event.target.value) / 100)} /></label>
    {error && <p role="alert">{error}</p>}
    <ol className="music-list">{TUNES.map((item, at) => <li key={item.id}><button aria-current={at === index ? 'true' : undefined} onClick={() => play(at)}><span>{item.title}<small>{item.by}</small></span><span>{clock(LENGTHS[at]!)}</span></button></li>)}</ol>
  </div>;
}
