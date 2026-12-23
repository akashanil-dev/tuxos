// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { V86 } from 'v86';
import { expect, it } from 'vitest';
import { fixSymlinkSizes } from './filesystem';

it('reports real symlink lengths on the pinned v86 filesystem, including legacy restores', async () => {
  const vm = new V86({
    wasm_path: fileURLToPath(new URL('../../../../node_modules/v86/build/v86.wasm', import.meta.url)),
    filesystem: {}, memory_size: 16 * 1024 * 1024, autostart: false,
    disable_keyboard: true, disable_mouse: true, disable_speaker: true,
  });
  try {
    await new Promise<void>(resolve => vm.add_listener('emulator-ready', resolve));
    const fs = (vm as unknown as { fs9p: {
      CreateSymlink(name: string, parent: number, target: string): number;
      GetInode(id: number): { size: number; mode: number; symlink: string };
      get_state(): unknown[];
      set_state(state: unknown[]): void;
    } }).fs9p;
    const legacy = fs.CreateSymlink('old', 0, '/bin/nano');
    expect(fs.GetInode(legacy).size).toBe(0); // The upstream regression this shim covers.
    fixSymlinkSizes(vm);
    expect(fs.GetInode(legacy).size).toBe(9);
    const unicode = fs.CreateSymlink('new', 0, '/home/é.txt');
    expect(fs.GetInode(unicode).size).toBe(new TextEncoder().encode('/home/é.txt').length);
    fs.GetInode(legacy).size = 0; // An older snapshot written before the compatibility fix.
    const snapshot = fs.get_state();
    // v86's state serializer recursively invokes each inode's get_state method.
    snapshot[0] = (snapshot[0] as { get_state(): unknown[] }[]).map(inode => inode.get_state());
    fs.set_state(snapshot);
    expect(fs.GetInode(legacy).size).toBe(9);
    expect(fs.GetInode(legacy).symlink).toBe('/bin/nano');
    expect(fs.GetInode(unicode).size).toBe(12);
  } finally { await vm.destroy(); }
}, 15_000);
