import { defineModule } from '@tuxos/sdk';

export const linuxLabModule = defineModule({
  manifest: {
    id: 'linux-lab', version: '1.0.0', title: 'Linux Lab', capabilities: [], activation: ['onApp:linux-lab'],
    contributes: { apps: [{ id: 'linux-lab', title: 'Linux Lab', icon: 'linux-lab', category: 'System',
      description: 'Run real Linux programs and install packages in a private browser workspace.',
      keywords: 'terminal bash shell debian virtual machine vm real apt', defaultGeometry: { width: 980, height: 720 } }] },
  },
  activate() {},
});
