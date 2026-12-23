import type { ModuleManifest } from '@tuxos/sdk';
export const manifest: ModuleManifest = {
  id: 'try-linux', title: 'Try Linux', version: '1.0.0', requires: ['exploration'], capabilities: ['exploration:read', 'exploration:write'], activation: ['onApp:try-linux', 'onApp:from-windows'],
  contributes: { apps: [{ id: 'try-linux', title: 'Try Linux', icon: 'try-linux', category: 'Education', description: 'Find a distribution and explore real Linux through a VM or live USB.', keywords: 'install distro distribution usb download mint ubuntu fedora', defaultGeometry: { width: 820, height: 650 } },
    { id: 'from-windows', title: 'Coming from Windows?', icon: 'from-windows', category: 'Education', description: 'See what happens to your apps, games and files on Linux.', keywords: 'photoshop adobe steam games gaming discord zoom whatsapp video vlc antivirus microsoft switch hardware exe', defaultGeometry: { width: 860, height: 640 } }] },
};
