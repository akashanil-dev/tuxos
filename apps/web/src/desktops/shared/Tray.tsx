import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getVolume, onVolume, setVolume } from '@tuxos/appearance/sound';
import { Icon, StatusIcons } from './Icons';
import { dateText, useNow } from './Clock';

/** A panel button with a small window attached: above it on a bottom panel, below it on a top one. */
function TrayPopover({ label, className = '', title, face, children }: {
  label: string; className?: string; title?: string; face: React.ReactNode; children(close: () => void): React.ReactNode;
}) {
  const [place, setPlace] = useState<React.CSSProperties | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!place) return;
    panel.current?.focus();
    const close = () => setPlace(null);
    const away = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) close(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); button.current?.focus(); } };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key); window.addEventListener('resize', close);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); window.removeEventListener('resize', close); };
  }, [place]);
  const toggle = () => {
    if (place) return setPlace(null);
    const box = button.current!.getBoundingClientRect(), width = Math.min(290, innerWidth - 16);
    setPlace({ width, left: Math.max(8, Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2)),
      ...(box.top > innerHeight / 2 ? { bottom: innerHeight - box.top + 8 } : { top: box.bottom + 8 }) });
  };
  return <>
    <button ref={button} type="button" className={`tray-button ${className} ${place ? 'active' : ''}`} aria-label={label} aria-haspopup="dialog" aria-expanded={!!place} title={title ?? label} onClick={toggle}>{face}</button>
    {/* Outside the panel, so nothing on the desktop can cover it, but inside its theme. */}
    {place && createPortal(<div ref={panel} className="tray-popover" role="dialog" aria-label={label} tabIndex={-1} style={place}>{children(() => setPlace(null))}</div>, button.current?.closest('main') ?? document.body)}
  </>;
}

export function VolumeSlider() {
  const [volume, setShown] = useState(getVolume);
  const beforeMute = useRef(volume || 0.7);
  useEffect(() => onVolume(setShown), []);
  return <div className="tray-row"><button type="button" aria-label={volume ? 'Mute' : 'Unmute'} className={volume ? '' : 'muted'} onClick={() => { if (volume) { beforeMute.current = volume; setVolume(0); } else setVolume(beforeMute.current); }}><Icon name="volume" /></button>
    <input type="range" aria-label="Volume" min="0" max="100" value={Math.round(volume * 100)} onChange={event => setVolume(Number(event.target.value) / 100)} /><span>{Math.round(volume * 100)}%</span></div>;
}

interface Battery extends EventTarget { level: number; charging: boolean }
/** Your computer's real connection and battery, as far as the browser tells. */
export function DeviceStatus() {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    let source: Battery | undefined, active = true;
    const read = () => { if (active && source) setBattery({ level: source.level, charging: source.charging }); };
    void (navigator as Navigator & { getBattery?(): Promise<Battery> }).getBattery?.().then(found => {
      if (!active) return;
      source = found; read();
      found.addEventListener('levelchange', read); found.addEventListener('chargingchange', read);
    }).catch(() => undefined);
    return () => { active = false; window.removeEventListener('online', update); window.removeEventListener('offline', update); source?.removeEventListener('levelchange', read); source?.removeEventListener('chargingchange', read); };
  }, []);
  // A desktop computer reports a full battery that is always charging.
  const charge = battery && !(battery.level === 1 && battery.charging) ? `${Math.round(battery.level * 100)}%${battery.charging ? ', charging' : ''}` : 'Plugged in';
  return <><div className="tray-row"><Icon name="wifi" /><span>Internet</span><strong>{online ? 'Connected' : 'Offline'}</strong></div>
    <div className="tray-row"><Icon name="battery" /><span>Battery</span><strong>{charge}</strong></div></>;
}

export function StatusButton({ open, className = '' }: { open(appId: string): void; className?: string }) {
  return <TrayPopover label="Volume, network and battery" className={`tray-status ${className}`} face={<StatusIcons />}>
    {close => <><VolumeSlider /><DeviceStatus /><button type="button" className="tray-settings" onClick={() => { close(); open('settings'); }}>Settings…</button></>}
  </TrayPopover>;
}

export function ClockButton({ className = '', children }: { className?: string; children: React.ReactNode }) {
  const now = useNow();
  return <TrayPopover label="Calendar" className={className} title={now.toLocaleString()} face={children}>{() => <Calendar />}</TrayPopover>;
}

/** The weeks of a month, starting on Monday, with empty places before its first day. */
export function monthDays(year: number, month: number): (number | null)[] {
  const blank = (new Date(year, month, 1).getDay() + 6) % 7;
  return [...Array<null>(blank).fill(null), ...Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, day) => day + 1)];
}
function Calendar() {
  const today = useNow();
  const [shift, setShift] = useState(0);
  const month = new Date(today.getFullYear(), today.getMonth() + shift, 1);
  return <div className="tray-calendar"><p>{today.toLocaleDateString([], { weekday: 'long' })}<strong>{dateText(today)}</strong></p>
    <header><button type="button" aria-label="Previous month" onClick={() => setShift(shift - 1)}>‹</button><button type="button" title="Back to today" onClick={() => setShift(0)}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</button><button type="button" aria-label="Next month" onClick={() => setShift(shift + 1)}>›</button></header>
    <div className="tray-days">{Array.from({ length: 7 }, (_, day) => <small key={day}>{new Date(2024, 0, day + 1).toLocaleDateString([], { weekday: 'narrow' })}</small>)}
      {monthDays(month.getFullYear(), month.getMonth()).map((day, index) => <span key={index} aria-current={day === today.getDate() && !shift ? 'date' : undefined}>{day}</span>)}</div></div>;
}
