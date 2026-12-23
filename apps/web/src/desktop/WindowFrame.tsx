import type { Window as SessionWindow } from '@tuxos/kernel';
import type { SystemClient } from '@tuxos/system';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PopupMenu, type MenuItem } from '../desktops/shared/Menu';
import { usePointerDrag } from '../hooks/usePointerDrag';
import { getLazyView, retryView } from '../views';
import { AppErrorBoundary } from './AppErrorBoundary';
import { clampGeometry, resizeGeometry, snapGeometry, snapZone, type Edge, type SnapZone } from './geometry';

export interface Insets {
  top: number;
  bottom: number;
}

export interface Geometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Window decorations, one per desktop environment: KDE's Breeze (icon, title, three buttons), GNOME's
 * Adwaita (title, close only), CDE's Motif (window-menu button, title, minimise and maximise boxes) and
 * Hyprland's bare border (no title bar at all on a wide screen).
 */
export type Decoration = 'breeze' | 'adwaita' | 'motif' | 'borderless';

interface WindowFrameProps {
  system: SystemClient;
  window: SessionWindow;
  focused: boolean;
  /** Space the desktop's panels take, which windows keep clear of. */
  insets: Insets;
  decoration: Decoration;
  icon?: React.ReactNode;
  /** A tiling window manager's placement. Tiled windows can't be dragged, resized or maximised. */
  tiled?: Geometry;
  /** On another workspace: kept mounted, so apps keep their state, but not shown. */
  offWorkspace?: boolean;
  active?: boolean;
  closing?: boolean;
  /** Ask to close this window. The app may refuse (unsaved changes), so this goes through the desktop. */
  onClose(): void;
  /** Lets an app veto closing, e.g. to ask about unsaved changes. */
  setCloseGuard(guard: (() => boolean) | null): void;
  /** Extra entries for CDE's window menu, such as moving the window to another workspace. */
  windowMenu?: MenuItem[];
}

const MIN_WIDTH = 240;
const MIN_HEIGHT = 160;

export function WindowFrame(props: WindowFrameProps) {
  const { system, window, focused, insets, decoration, icon, tiled, offWorkspace, onClose, setCloseGuard } = props;
  const initialGeometry = () => {
    if (!window.centerOnLaunch) return geometryOf(window);
    const box = clampGeometry(geometryOf(window), { width: globalThis.innerWidth, height: globalThis.innerHeight }, insets);
    return window.centerOnLaunch ? { ...box, x: Math.max(0, (globalThis.innerWidth - box.width) / 2), y: insets.top + Math.max(0, (globalThis.innerHeight - insets.top - insets.bottom - box.height) / 2) } : box;
  };
  const [preview, setPreview] = useState<Geometry>(initialGeometry);
  useLayoutEffect(() => {
    if (!window.centerOnLaunch) return;
    const box = initialGeometry();
    setPreview(box);
    void system.dispatch('session.resize', { id: window.id, width: box.width, height: box.height });
    void system.dispatch('session.move', { id: window.id, x: box.x, y: box.y });
  }, [window.id, window.centerOnLaunch, system]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const View = getLazyView(window.appId);
  const [, setAttempt] = useState(0);
  // Apps get one stable function for the window's whole life, whatever the desktop passes on each render.
  const guardTarget = useRef(setCloseGuard);
  guardTarget.current = setCloseGuard;
  const guard = useCallback((next: (() => boolean) | null) => guardTarget.current(next), []);
  const fixed = Boolean(tiled) || window.maximized;

  useEffect(() => {
    if (!window.centerOnLaunch) setPreview(geometryOf(window));
  }, [window.x, window.y, window.width, window.height]);

  const start = useRef({ x: 0, y: 0, moved: false, box: preview, edge: 'se' as Edge });
  /** The size to return to when a snapped or maximised window is dragged away from the edge. */
  const restore = useRef<{ width: number; height: number } | null>(null);
  const [zone, setZone] = useState<SnapZone | null>(null);
  const viewport = () => ({ width: globalThis.innerWidth, height: globalThis.innerHeight });
  const pointer = (event: React.PointerEvent) => ({ x: pointerX(event), y: pointerY(event) });

  const place = (box: Geometry) => {
    setPreview(box);
    void system.dispatch('session.move', { id: window.id, ...box });
  };
  const snapTo = (target: SnapZone, size: { width: number; height: number }) => {
    restore.current ??= { width: size.width, height: size.height };
    if (target === 'maximize') { if (!window.maximized) toggleMaximize(); }
    else place(snapGeometry(target, viewport(), insets));
  };

  const dragTo = (event: React.PointerEvent) => {
    const at = pointer(event);
    const from = start.current;
    if (!from.moved) {
      if (Math.hypot(at.x - from.x, at.y - from.y) < 4) return null;
      from.moved = true;
      const size = restore.current ?? (window.maximized ? { width: window.width, height: window.height } : null);
      if (size) {
        // Leaving an edge: give the window its own size back, still under the pointer.
        const ratio = Math.min(1, Math.max(0, (from.x - from.box.x) / from.box.width));
        from.box = { ...size, x: from.x - size.width * ratio, y: from.box.y };
        restore.current = null;
        if (window.maximized) toggleMaximize();
      }
    }
    const { width, height } = from.box;
    return { width, height, ...clampPosition(from.box.x + at.x - from.x, from.box.y + at.y - from.y, width, insets) };
  };
  const zoneAt = (event: React.PointerEvent) => (globalThis.innerWidth < 720 ? null : snapZone(pointer(event), viewport(), insets));
  const cancelDrag = () => { setZone(null); setPreview(geometryOf(window)); };
  const drag = usePointerDrag((event) => {
    const box = dragTo(event);
    if (!box) return;
    setPreview(box);
    setZone(zoneAt(event));
  }, (event) => {
    const box = dragTo(event);
    setZone(null);
    if (!box) return;
    const target = zoneAt(event);
    if (!target) return place(box);
    if (target === 'maximize') place({ ...box, y: insets.top });
    snapTo(target, box);
  }, cancelDrag);

  const resizeTo = (event: React.PointerEvent) => {
    const at = pointer(event);
    return resizeGeometry(start.current.box, start.current.edge, at.x - start.current.x, at.y - start.current.y, viewport(), insets);
  };
  const resize = usePointerDrag((event) => setPreview(resizeTo(event)), (event) => {
    const box = resizeTo(event);
    restore.current = null;
    if (box.x !== start.current.box.x || box.y !== start.current.box.y) return place(box);
    setPreview(box);
    void system.dispatch('session.resize', { id: window.id, width: box.width, height: box.height });
  }, () => setPreview(geometryOf(window)));
  const resizeFrom = (edge: Edge) => ({
    onPointerDown(event: React.PointerEvent) {
      if (event.button > 0) return;
      focus();
      event.stopPropagation();
      start.current = { ...pointer(event), moved: true, box: preview, edge };
      resize.onPointerDown(event);
    },
    onPointerMove: resize.onPointerMove,
    onPointerUp: resize.onPointerUp,
    onPointerCancel: resize.onPointerCancel,
  });

  // Super+arrows snap the focused window, as in Windows, GNOME and Plasma. Browsers on Windows never see the
  // Super key, so Ctrl+Alt+arrows do the same.
  const snapKey = useRef<(key: string) => boolean>(() => false);
  snapKey.current = (key) => {
    if (tiled || globalThis.innerWidth < 720) return false;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (window.maximized) toggleMaximize();
      snapTo(key === 'ArrowLeft' ? 'left' : 'right', window);
    } else if (key === 'ArrowUp') { if (!window.maximized) toggleMaximize(); }
    else if (key === 'ArrowDown') {
      if (window.maximized) toggleMaximize();
      else if (restore.current) {
        const size = restore.current;
        restore.current = null;
        place(clampGeometry({ ...size, x: (globalThis.innerWidth - size.width) / 2, y: insets.top + 40 }, viewport(), insets));
      } else minimize();
    } else return false;
    return true;
  };
  const listens = focused && props.active !== false && !window.minimized && !offWorkspace;
  useEffect(() => {
    if (!listens) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || (event.ctrlKey && event.altKey)) || event.shiftKey) return;
      if (snapKey.current(event.key)) { event.preventDefault(); event.stopPropagation(); }
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => globalThis.removeEventListener('keydown', onKey, true);
  }, [listens]);

  const focus = () => {
    if (!focused) void system.dispatch('session.focus', { id: window.id });
  };
  const minimize = () => void system.dispatch('session.minimize', { id: window.id });
  const toggleMaximize = () => {
    if (!tiled) void system.dispatch('session.toggleMaximize', { id: window.id });
  };
  const stopPointer = (event: React.PointerEvent) => event.stopPropagation();
  const box: Geometry = tiled ?? (window.maximized ? maximizedGeometry(insets) : preview);

  return <>{zone && <SnapPreview zone={zone} insets={insets} zIndex={window.z} />}<section
    className={`app-window app-${window.appId} deco-${decoration} ${focused ? 'focused' : ''} `
      + `${window.maximized ? 'maximized' : ''} ${tiled ? 'tiled' : ''} ${props.closing ? 'closing' : ''}`}
    style={{
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      zIndex: window.z,
      display: window.minimized || offWorkspace ? 'none' : undefined,
    }}
    aria-hidden={window.minimized || offWorkspace || undefined}
    aria-label={window.title}
    data-tutor-target={`window:${window.id}`}
    onPointerDown={focus}
    onClickCapture={focus}
    onFocusCapture={focus}
  >
    <header
      onPointerDown={(event) => {
        if (tiled || (event.target as HTMLElement).closest('button')) return;
        start.current = { ...pointer(event), moved: false, box, edge: 'se' };
        drag.onPointerDown(event);
      }}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest('button')) toggleMaximize(); }}
    >
      {decoration === 'motif' && <button
        className="window-button menu"
        aria-label={`Window menu for ${window.title}`}
        title="Window menu (double-click to close)"
        onPointerDown={stopPointer}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setMenu({ x: rect.left, y: rect.bottom + 2 });
        }}
        onDoubleClick={onClose}
      />}
      {decoration === 'breeze' && <span className="window-app-icon">{icon}</span>}
      <span className="window-title">{window.title}</span>
      <div className="window-buttons">
        {(decoration === 'breeze' || decoration === 'motif') && <>
          <WindowButton label={`Minimize ${window.title}`} kind="minimize" onClick={minimize} onPointerDown={stopPointer} />
          <WindowButton
            label={`Maximize ${window.title}`}
            kind="maximize"
            onClick={toggleMaximize}
            onPointerDown={stopPointer}
          />
        </>}
        {decoration !== 'motif'
          && <WindowButton label={`Close ${window.title}`} kind="close" onClick={onClose} onPointerDown={stopPointer} />}
      </div>
    </header>
    <div className="window-content">
      {View ? <AppErrorBoundary title={window.title} retry={() => { retryView(window.appId); setAttempt(value => value + 1); }}>
        <View active={focused && props.active !== false && !window.minimized && !offWorkspace} system={system} windowId={window.id} args={window.args} setCloseGuard={guard} />
      </AppErrorBoundary> : <p className="window-loading">This app is currently unavailable. Its saved records are kept. Re-enable it in Plugins or restore a compatible system backup.</p>}
    </div>
    {!fixed && <>
      {EDGES.map((edge) => <div key={edge} className={`resize-edge ${edge}`} aria-hidden="true" {...resizeFrom(edge)} />)}
      <button className="resize-handle" aria-label={`Resize ${window.title}`} {...resizeFrom('se')} />
    </>}
    {menu && <PopupMenu
      x={menu.x}
      y={menu.y}
      onClose={() => setMenu(null)}
      items={[
        { label: 'Restore', run: () => { if (window.maximized) toggleMaximize(); } },
        { label: 'Minimize', run: minimize },
        { label: 'Maximize', run: () => { if (!window.maximized) toggleMaximize(); } },
        ...(props.windowMenu?.length ? ['separator' as const, ...props.windowMenu] : []),
        'separator',
        { label: 'Close', run: onClose },
      ]}
    />}
  </section></>;
}

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'sw'];

/** Where the window will land if it is dropped now. */
function SnapPreview({ zone, insets, zIndex }: { zone: SnapZone; insets: Insets; zIndex: number }) {
  const box = zone === 'maximize' ? maximizedGeometry(insets)
    : snapGeometry(zone, { width: globalThis.innerWidth, height: globalThis.innerHeight }, insets);
  return <div className="snap-preview" aria-hidden="true" style={{ left: box.x, top: box.y, width: box.width, height: box.height, zIndex }} />;
}

const GLYPHS = {
  minimize: <path d="M4.5 6.5 8 10l3.5-3.5" />,
  maximize: <path d="M4.5 9.5 8 6l3.5 3.5" />,
  close: <path d="M5 5l6 6M11 5l-6 6" />,
};

function WindowButton({ label, kind, onClick, onPointerDown }: {
  label: string;
  kind: keyof typeof GLYPHS;
  onClick(): void;
  onPointerDown(event: React.PointerEvent): void;
}) {
  return <button aria-label={label} className={`window-button ${kind}`} onClick={onClick} onPointerDown={onPointerDown}>
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      {GLYPHS[kind]}
    </svg>
  </button>;
}

function geometryOf(window: SessionWindow): Geometry {
  return { x: window.x, y: window.y, width: window.width, height: window.height };
}

/** Keep at least 40px of the title bar on screen, and never under a panel. */
function clampPosition(x: number, y: number, width: number, insets: Insets) {
  const box = clampGeometry({ x, y, width, height: 160 }, { width: globalThis.innerWidth, height: globalThis.innerHeight }, insets);
  return { x: box.x, y: box.y };
}

function maximizedGeometry(insets: Insets): Geometry {
  return {
    x: 0,
    y: insets.top,
    width: Math.max(MIN_WIDTH, globalThis.innerWidth),
    height: Math.max(MIN_HEIGHT, globalThis.innerHeight - insets.top - insets.bottom),
  };
}

function pointerX(event: React.PointerEvent): number {
  return Number.isFinite(event.clientX) ? event.clientX : 0;
}

function pointerY(event: React.PointerEvent): number {
  return Number.isFinite(event.clientY) ? event.clientY : 0;
}
