import { createElement, useEffect, useState, type ComponentType } from 'react';
import type { AppViewProps } from '@tuxos/system';

export type { AppViewProps } from '@tuxos/system';
type ViewModule = { default: ComponentType<AppViewProps> };

// Each app's window content, loaded only when its first window opens.
export const views: Record<string, () => Promise<ViewModule>> = {
  'learn-adventure': () => import('@tuxos/module-learn-adventure/view'),
  'try-linux': () => import('@tuxos/module-try-linux/view'),
  'know-your-distro': () => import('@tuxos/module-know-your-distro/view'),
  play: () => import('@tuxos/module-exploration/view'),
  'command-reference': () => import('@tuxos/module-exploration/view'),
  'exploration-achievements': () => import('@tuxos/module-exploration/view'),
  'pipe-dream': () => import('@tuxos/module-pipe-dream/view'),
  about: () => import('@tuxos/module-about/view'),
  terminal: () => import('@tuxos/module-terminal/view'),
  files: () => import('@tuxos/module-files/view'),
  editor: () => import('@tuxos/module-editor/view'),
  'learn-filesystem': () => import('@tuxos/module-learn-filesystem/view'),
  'learn-linux': () => import('./screens/LearningHub'),
  'learn-linux-terminal': () => import('./screens/LearningTerminal'),
  'learn-docker': () => import('@tuxos/module-learn-docker/view'),
  'chmod-arcade': () => import('@tuxos/module-chmod-arcade/view'),
  settings: () => import('@tuxos/module-settings/view'),
  'from-windows': () => import('@tuxos/module-try-linux/windows-view'),
  browser: () => import('@tuxos/module-everyday/browser'),
  photos: () => import('@tuxos/module-everyday/photos'),
  music: () => import('@tuxos/module-everyday/music'),
  calculator: () => import('@tuxos/module-everyday/calculator'),
  office: () => import('@tuxos/module-everyday/office'),
  plugins: () => import('./plugins/PluginManager'),
  'package-practice': () => import('./software/PackagePractice'),
  software: () => import('./software/SoftwareShop'),
  'linux-lab': () => import('./linux-lab/LinuxLab'),
};

type View = ComponentType<AppViewProps>;
interface Loading { promise: Promise<View>; view?: View; error?: unknown }

const wrappers = new Map<string, View>();
const loading = new Map<string, Loading>();
export const dynamicViews = new Map<string, () => Promise<ViewModule>>();

function load(appId: string, loader: () => Promise<ViewModule>): Loading {
  const current = loading.get(appId);
  if (current) return current;
  const entry: Loading = { promise: loader().then(module => (entry.view = module.default)) };
  entry.promise.catch(cause => { entry.error = cause; });
  loading.set(appId, entry);
  return entry;
}
function forget(appId: string): void { wrappers.delete(appId); loading.delete(appId); }

/** Forget a failed download, so the next attempt fetches it again. */
export function retryView(appId: string): void { forget(appId); }

export function registerView(appId: string, loader: () => Promise<ViewModule>): void {
  dynamicViews.set(appId, loader);
  forget(appId);
}

export function unregisterView(appId: string): void {
  dynamicViews.delete(appId);
  forget(appId);
}

/** Fetch an app's code before it is opened. A failure is forgotten, so opening the app tries again. */
export function preloadView(appId: string): Promise<void> {
  const loader = views[appId];
  if (!loader || loading.has(appId) || savesData()) return Promise.resolve();
  const entry = load(appId, loader);
  return entry.promise.then(() => undefined, () => { if (loading.get(appId) === entry) loading.delete(appId); });
}

/** Apps newcomers open first, fetched one at a time while the desktop is idle. */
const COMMON = ['files', 'terminal', 'browser', 'from-windows', 'software', 'settings', 'play', 'learn-linux', 'linux-lab', 'photos', 'music', 'calculator', 'office', 'learn-adventure'];
export function preloadCommonViews(): () => void {
  let active = true;
  const idle = (run: () => void) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 200);
  };
  const next = (index: number) => {
    if (active && index < COMMON.length) idle(() => { if (active) void preloadView(COMMON[index]!).then(() => next(index + 1)); });
  };
  if (!savesData()) next(0);
  return () => { active = false; };
}

function savesData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData || connection?.effectiveType?.includes('2g'));
}

/**
 * The component for an app's window, which fetches the app's code when first shown. This deliberately avoids
 * React.lazy: once Suspense has shown a fallback, React keeps it up for at least 300 ms, so every app felt slow
 * the first time even though its code arrives within a few milliseconds.
 */
export function getLazyView(appId: string): View | null {
  const loader = dynamicViews.get(appId) ?? views[appId];
  if (!loader) return null;
  let wrapper = wrappers.get(appId);
  if (!wrapper) {
    wrapper = function AppView(props: AppViewProps) {
      const [entry] = useState(() => load(appId, loader));
      const [, refresh] = useState(0);
      useEffect(() => {
        if (entry.view) return;
        let active = true;
        const update = () => { if (active) refresh(count => count + 1); };
        entry.promise.then(update, update);
        return () => { active = false; };
      }, [entry]);
      if (entry.view) return createElement(entry.view, props);
      if (entry.error !== undefined) throw entry.error;
      return createElement('p', { className: 'window-loading', role: 'status' }, 'Opening…');
    };
    wrappers.set(appId, wrapper);
  }
  return wrapper;
}
