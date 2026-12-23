export interface Geometry { x: number; y: number; width: number; height: number }
export function clampGeometry(box: Geometry, viewport: { width: number; height: number }, insets: { top: number; bottom: number }): Geometry {
  const width = Math.min(Math.max(240, box.width), Math.max(240, viewport.width));
  const height = Math.min(Math.max(160, box.height), Math.max(160, viewport.height - insets.top - insets.bottom));
  return { width, height, x: Math.max(0, Math.min(box.x, viewport.width - width)), y: Math.max(insets.top, Math.min(box.y, viewport.height - insets.bottom - height)) };
}

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export type SnapZone = 'left' | 'right' | 'maximize' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
type Size = { width: number; height: number };
type Panels = { top: number; bottom: number };
const MIN = { width: 240, height: 160 };

/** Resize from any edge or corner. The opposite side stays where it is. */
export function resizeGeometry(box: Geometry, edge: Edge, dx: number, dy: number, viewport: Size, insets: Panels): Geometry {
  const right = box.x + box.width, bottom = box.y + box.height;
  const next = { ...box };
  if (edge.includes('e')) next.width = Math.max(MIN.width, Math.min(viewport.width - box.x, box.width + dx));
  if (edge.includes('s')) next.height = Math.max(MIN.height, Math.min(viewport.height - insets.bottom - box.y, box.height + dy));
  if (edge.includes('w')) { next.x = Math.min(right - MIN.width, Math.max(0, box.x + dx)); next.width = right - next.x; }
  if (edge.includes('n')) { next.y = Math.min(bottom - MIN.height, Math.max(insets.top, box.y + dy)); next.height = bottom - next.y; }
  return next;
}

/** Which snap area the pointer is in while dragging: the sides, the corners or the top edge. */
export function snapZone(pointer: { x: number; y: number }, viewport: Size, insets: Panels): SnapZone | null {
  const area = viewport.height - insets.top - insets.bottom;
  const side = pointer.x <= 8 ? 'left' : pointer.x >= viewport.width - 9 ? 'right' : null;
  if (side) {
    if (pointer.y < insets.top + area / 5) return `top-${side}`;
    if (pointer.y > insets.top + area * 4 / 5) return `bottom-${side}`;
    return side;
  }
  return pointer.y <= insets.top + 4 ? 'maximize' : null;
}

export function snapGeometry(zone: Exclude<SnapZone, 'maximize'>, viewport: Size, insets: Panels): Geometry {
  const width = Math.max(MIN.width, Math.floor(viewport.width / 2));
  const full = Math.max(MIN.height, viewport.height - insets.top - insets.bottom);
  const height = zone.includes('-') ? Math.max(MIN.height, Math.floor(full / 2)) : full;
  return { width, height, x: zone.endsWith('left') ? 0 : viewport.width - width, y: zone.startsWith('bottom') ? insets.top + full - height : insets.top };
}
