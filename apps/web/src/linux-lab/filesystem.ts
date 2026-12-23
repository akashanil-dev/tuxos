/**
 * v86 0.5.494 creates 9p symlinks with size=0. Debian's update-alternatives
 * uses lstat.st_size as its readlink buffer size, so removal/upgrade fails with
 * EINVAL. Report the UTF-8 target length, as a Linux filesystem does. Apply this
 * to newly created links and to old images/snapshots as well. Runtime is pinned.
 */
interface Inode { mode: number; size: number; symlink: string }
interface Filesystem {
  inodes: Inode[];
  GetInode(id: number): Inode;
  CreateSymlink(name: string, parent: number, target: string): number;
  set_state(state: unknown): void;
}
export function fixSymlinkSizes(vm: unknown): void {
  const fs = (vm as { fs9p: Filesystem }).fs9p;
  if (!fs?.inodes || typeof fs.CreateSymlink !== 'function' || typeof fs.set_state !== 'function') throw new Error('Unsupported Linux filesystem runtime.');
  const encoder = new TextEncoder();
  const repair = (inode: Inode) => {
    if ((inode.mode & 0xf000) === 0xa000) inode.size = encoder.encode(inode.symlink).byteLength;
  };
  fs.inodes.forEach(repair);
  const create = fs.CreateSymlink;
  fs.CreateSymlink = function(name, parent, target) {
    const id = create.call(this, name, parent, target);
    repair(this.GetInode(id));
    return id;
  };
  const restore = fs.set_state;
  fs.set_state = function(state) {
    restore.call(this, state);
    this.inodes.forEach(repair);
  };
}
