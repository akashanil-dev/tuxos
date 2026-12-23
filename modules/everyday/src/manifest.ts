import type { ModuleManifest } from '@tuxos/sdk';

const ids = ['browser', 'photos', 'music', 'calculator', 'office'];
/** The apps people expect on any computer, so a newcomer can do something familiar straight away. */
export const manifest: ModuleManifest = {
  id: 'everyday', title: 'Everyday apps', version: '1.0.0', capabilities: [], activation: ids.map(id => `onApp:${id}` as const),
  contributes: { apps: [
    { id: 'browser', title: 'Web Browser', icon: 'browser', category: 'Internet', description: 'Read Wikipedia, explore maps and open websites.',
      keywords: 'firefox chrome chromium edge brave internet web google', defaultGeometry: { width: 980, height: 660 } },
    { id: 'photos', title: 'Photos', icon: 'photos', category: 'Graphics', description: 'Look at pictures and set your wallpaper.',
      keywords: 'photo images picture viewer gallery gwenview', defaultGeometry: { width: 860, height: 600 } },
    { id: 'music', title: 'Music Player', icon: 'music', category: 'Multimedia', description: 'Play a few tunes made for TuxOS.',
      keywords: 'audio sound songs spotify vlc rhythmbox media', defaultGeometry: { width: 460, height: 560 } },
    { id: 'calculator', title: 'Calculator', icon: 'calculator', category: 'Utilities', description: 'Quick sums, brackets, powers and percentages.',
      keywords: 'calc math sums numbers', defaultGeometry: { width: 340, height: 500 } },
    { id: 'office', title: 'Office', icon: 'office', category: 'Office', description: 'Write a document or fill in a spreadsheet.', instance: 'multiple',
      keywords: 'word excel libreoffice writer calc document spreadsheet docx microsoft', defaultGeometry: { width: 860, height: 620 } },
  ] },
};
