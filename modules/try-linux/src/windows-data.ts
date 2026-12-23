// What happens to the programs people use on Windows. Reviewed on 2026-12-23; support changes, so every claim
// that can change links to a place that keeps track of it.
export type Verdict = 'works' | 'alternative' | 'no';
export interface Program { name: string; verdict: Verdict; answer: string; app?: string; words?: string }

export const VERDICTS: Record<Verdict, string> = { works: 'Works on Linux', alternative: 'Use something else', no: 'Does not work' };
export const PROGRAMS: Program[] = [
  { name: 'Chrome, Edge, Firefox, Brave', verdict: 'works', answer: 'All have official Linux versions. Sign in and your bookmarks, passwords and extensions come back.', app: 'browser', words: 'browser internet' },
  { name: 'Discord, Slack, Zoom, Telegram', verdict: 'works', answer: 'Official Linux apps. They also run in a browser.', words: 'chat meeting video call' },
  { name: 'Spotify', verdict: 'works', answer: 'There is a Linux app made by Spotify developers, though they call it unsupported. The web player works too.', app: 'music', words: 'music' },
  { name: 'VLC, OBS Studio, Blender, Audacity', verdict: 'works', answer: 'The same free programs you know. Many started on Linux.', words: 'video 3d stream record' },
  { name: 'Steam', verdict: 'works', answer: 'Official Linux app. It runs most Windows games through Proton. See Games.', words: 'games gaming' },
  { name: 'VS Code, JetBrains, Git, Docker', verdict: 'works', answer: 'Official Linux versions. Programming tools are often easier to install here.', app: 'terminal', words: 'coding programming developer' },
  { name: 'WhatsApp', verdict: 'works', answer: 'No Linux app from Meta, but WhatsApp Web works in any browser.', words: 'chat' },
  { name: 'Microsoft Word, Excel, PowerPoint', verdict: 'alternative', answer: 'No desktop version for Linux. Office on the web works in a browser, and LibreOffice is free and opens the same files. Complicated layouts and macros can come out differently, so test your important files.', app: 'office', words: 'office 365 docx xlsx' },
  { name: 'Outlook', verdict: 'alternative', answer: 'Use Outlook on the web, or Thunderbird for mail and calendars.', words: 'mail email office' },
  { name: 'OneDrive', verdict: 'alternative', answer: 'No official app. The website works, and Dropbox has a Linux version.', words: 'cloud files google drive' },
  { name: 'Photoshop', verdict: 'alternative', answer: 'Adobe makes no Linux version. Photoshop on the web runs in a browser with fewer features. GIMP and Krita are free and capable, but they are different programs to learn.', app: 'photos', words: 'adobe photo image creative cloud lightroom' },
  { name: 'Illustrator', verdict: 'alternative', answer: 'Adobe makes no Linux version. Inkscape is the usual replacement.', words: 'adobe vector' },
  { name: 'Premiere Pro, After Effects', verdict: 'alternative', answer: 'Adobe makes no Linux version. DaVinci Resolve has one, and Kdenlive is free. If your job depends on Adobe, keep Windows or use a Mac.', words: 'adobe video editing' },
  { name: 'Notepad, Paint, Calculator, Snipping Tool', verdict: 'alternative', answer: 'Every Linux desktop comes with its own, already installed.', app: 'editor', words: 'screenshot' },
  { name: 'Antivirus', verdict: 'alternative', answer: 'Home users rarely install one. Software comes from a trusted store and updates together. You still need to watch out for scams and phishing.', words: 'defender norton security' },
  { name: 'iTunes', verdict: 'no', answer: 'No Linux version. Apple Music works in a browser, but backing up an iPhone from Linux is limited.', words: 'apple iphone music' },
  { name: 'Printer and keyboard utilities', verdict: 'no', answer: 'Most printers, mice and keyboards simply work. The maker’s own Windows program for lights or special keys usually does not. Free tools such as OpenRGB and Piper cover some models.', words: 'rgb razer logitech hp driver' },
];

export const PLACES: { windows: string; linux: string; app?: string }[] = [
  { windows: 'File Explorer', linux: 'Files. Ctrl+C, Ctrl+V and dragging work as you expect.', app: 'files' },
  { windows: 'C:\\Users\\You', linux: 'Your home folder, /home/you. There are no drive letters: everything lives under /.', app: 'files' },
  { windows: 'Downloading a setup.exe', linux: 'A software store, like on your phone. One update button covers every program.', app: 'software' },
  { windows: 'Settings and Control Panel', linux: 'One Settings app. You can even swap the whole desktop.', app: 'settings' },
  { windows: 'PowerShell', linux: 'The Terminal. You can go for months without it, but it is a superpower.', app: 'terminal' },
  { windows: 'Win + ← / →', linux: 'The same keys snap windows here. Dragging to a screen edge works too.' },
  { windows: 'Forced restart for updates', linux: 'You choose when. Updates wait for you.' },
];

export const GAMES: { name: string; verdict: Verdict; note: string }[] = [
  { name: 'Most single-player games on Steam', verdict: 'works', note: 'Steam’s Proton runs the Windows version. The Steam Deck is a Linux computer.' },
  { name: 'Counter-Strike 2, Dota 2', verdict: 'works', note: 'Made for Linux by Valve.' },
  { name: 'Minecraft: Java Edition', verdict: 'works', note: 'Official Linux launcher.' },
  { name: 'Epic and GOG games', verdict: 'works', note: 'Mostly fine through the free Heroic launcher.' },
  { name: 'Fortnite', verdict: 'alternative', note: 'Playable since December 2026 as a beta with extra setup, but not on Steam Deck or SteamOS.' },
  { name: 'Valorant, League of Legends', verdict: 'no', note: 'Riot’s Vanguard anti-cheat does not support Linux.' },
];

export function findPrograms(query: string): Program[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return PROGRAMS.filter(program => words.every(word => `${program.name} ${program.words ?? ''}`.toLowerCase().includes(word)));
}

export interface Machine { cores?: number; memory?: number; graphics?: string; platform?: string; wide?: number }
export interface Check { title: string; state: 'good' | 'look' | 'unknown'; text: string }
/** Honest advice from the little a web page can see. Everything here stays in the browser. */
export function checkMachine({ cores, memory, graphics = '', platform = '' }: Machine): Check[] {
  const mac = /mac/i.test(platform), nvidia = /nvidia|geforce|quadro/i.test(graphics);
  return [
    mac ? { title: 'Computer', state: 'look', text: 'This looks like a Mac. Older Intel Macs can run many distributions. Apple Silicon needs Asahi Linux, which supports only some models.' }
      : { title: 'Computer', state: 'good', text: 'Most Windows laptops and desktops from the last ten years run Linux.' },
    !cores ? { title: 'Processor', state: 'unknown', text: 'Your browser does not say.' }
      : cores >= 4 ? { title: 'Processor', state: 'good', text: `${cores} threads. Plenty for any desktop.` }
        : { title: 'Processor', state: 'look', text: `${cores} threads. Choose a light desktop, such as Linux Mint Xfce.` },
    !memory ? { title: 'Memory', state: 'unknown', text: 'Your browser does not say. 4 GB is workable and 8 GB is comfortable.' }
      : memory >= 8 ? { title: 'Memory', state: 'good', text: `At least ${memory} GB. Comfortable.` }
        : memory >= 4 ? { title: 'Memory', state: 'good', text: `About ${memory} GB. Fine for everyday use.` }
          : { title: 'Memory', state: 'look', text: `About ${memory} GB. Choose a light desktop and keep few browser tabs open.` },
    !graphics ? { title: 'Graphics', state: 'unknown', text: 'Your browser does not say. Intel and AMD graphics work without setup.' }
      : nvidia ? { title: 'Graphics', state: 'look', text: 'NVIDIA. It works, but pick a distribution that offers NVIDIA’s driver for you, such as Pop!_OS, Mint or Ubuntu.' }
        : { title: 'Graphics', state: 'good', text: `${/amd|radeon/i.test(graphics) ? 'AMD' : /intel/i.test(graphics) ? 'Intel' : 'Your graphics'} should work without installing a driver.` },
    { title: 'Things a web page cannot see', state: 'unknown', text: 'Wi-Fi, sound, sleep and fingerprint readers. Test them with a live USB before you install: fingerprint readers and a few Wi-Fi chips are the usual trouble.' },
  ];
}
