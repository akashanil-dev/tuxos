// The desktop's volume, shared by the panel's slider and anything that plays sound.
const KEY = 'tuxos.volume';
const listeners = new Set<(volume: number) => void>();
let volume = 0.7;
try { const saved = Number(localStorage.getItem(KEY) ?? 'x'); if (saved >= 0 && saved <= 1) volume = saved; } catch { /* Use the default. */ }

/** From 0 (muted) to 1. */
export const getVolume = () => volume;
export function setVolume(next: number): void {
  volume = Math.min(1, Math.max(0, next));
  try { localStorage.setItem(KEY, String(volume)); } catch { /* It still applies until the page closes. */ }
  listeners.forEach(listener => listener(volume));
}
export function onVolume(listener: (volume: number) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
