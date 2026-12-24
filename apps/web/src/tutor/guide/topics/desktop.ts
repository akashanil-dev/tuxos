import type { Topic } from '../types';

export const DESKTOP: Topic[] = [
  {
    id: 'desktop-style', title: 'Changing the desktop', app: 'settings',
    ask: ['change the desktop environment', 'switch to gnome', 'switch to kde plasma', 'use hyprland', 'cde desktop', 'change theme colours', 'dark mode', 'make the desktop look different'],
    text: 'Open **Settings** → **Desktop environment** and pick KDE Plasma, GNOME, Hyprland or CDE. Your files and apps stay the same. **Desktop colours** is below it, '
      + 'and Theme Studio in **Plugins** has more. On real Linux too, the desktop is just a program you can swap.',
    related: ['wallpaper', 'plugins', 'shortcuts'],
  },
  {
    id: 'wallpaper', title: 'Changing the wallpaper', app: 'settings',
    ask: ['change the wallpaper', 'change desktop background', 'set a picture as wallpaper', 'locked wallpaper'],
    text: 'Open **Settings** → **Wallpaper**, or open a picture in **Photos** and press **Set as wallpaper**. Your own pictures cannot be used as wallpaper yet. '
      + 'One wallpaper, KDE 30th Anniversary, is earned by completing Linux lessons.',
    related: ['desktop-style', 'photos'],
  },
  {
    id: 'windows-snap', title: 'Moving and snapping windows',
    ask: ['snap windows', 'make a window bigger', 'windows side by side', 'tile two apps', 'split the screen', 'window on the left half', 'maximise or minimise a window', 'resize window', 'move a window', 'lost my window'],
    text: 'Drag a window by its title bar. Drop it at a side of the screen for half, in a corner for a quarter, or at the top to fill the screen. Resize it from any edge. '
      + 'On the keyboard, `Ctrl+Alt+Left` and `Ctrl+Alt+Right` snap it, `Ctrl+Alt+Up` maximises it and `Ctrl+Alt+Down` brings it back. The Super (Windows) key works too, where your browser passes it on. '
      + 'Hyprland arranges windows for you.',
    related: ['shortcuts', 'desktop-style'],
  },
  {
    id: 'launcher', title: 'Finding and opening apps',
    ask: ['open an app', 'search for an app', 'where is the start menu', 'find an app', 'where are all applications', 'launch a program', 'app launcher'],
    text: 'Double-click an icon on the desktop, or open the launcher in the panel and type part of a name. It is what Windows calls the Start menu. '
      + 'Tapping the Super (Windows) key opens it too, where your browser passes that key on. `Ctrl+Alt+T` opens a **Terminal**.',
    related: ['shortcuts', 'desktop-style', 'practice-packages'],
  },
  {
    id: 'shortcuts', title: 'Keyboard shortcuts',
    ask: ['keyboard shortcuts', 'desktop shortcuts', 'copy and paste in terminal', 'paste', 'clipboard', 'ctrl c', 'switch window'],
    text: 'In **Terminal**, Ctrl+C copies selected output; Ctrl+C without a selection interrupts a running command. Paste normally, use Tab to complete file names, and Up/Down to recall commands. '
      + '`Ctrl+Alt+T` opens a Terminal and `Ctrl+Alt` with an arrow snaps a window. In **Files**, `Ctrl+L` edits the location, `Ctrl+H` shows hidden files and Delete removes the selected item. '
      + 'A lesson may ask you to type instead of pasting; **Allow paste** lifts that.',
    related: ['windows-snap', 'navigation', 'fullscreen-programs'],
  },
  {
    id: 'files-app', title: 'Using Files', app: 'files',
    ask: ['delete a file', 'create a folder', 'make a new file', 'show hidden files', 'rename a file', 'find my files', 'recover a deleted file', 'open terminal here', 'use the files app'],
    text: 'In **Files**, **New Folder** is in the toolbar. **New File**, **Delete**, **Hidden files** and **Open terminal here** are in the ☰ menu. There is no trash, so deleting is final. '
      + 'In the **Terminal** the same files answer to `mkdir`, `touch`, `rm` and `mv` (which also renames).',
    related: ['navigation', 'office', 'saving'],
  },
  {
    id: 'browser', title: 'Using the Web Browser', app: 'browser',
    ask: ['browse the web', 'website will not open', 'open youtube', 'open google', 'web browser refuses a site', 'use firefox', 'use chrome'],
    text: '**Web Browser** opens Wikipedia, maps and other sites that allow it. Big sites such as Google and YouTube refuse to be shown inside another page, as protection against fake login screens, '
      + 'so it offers to open them in a new tab instead. On an installed Linux you use the real Firefox, Chrome, Brave or Edge.',
    related: ['from-windows', 'lab-internet'],
  },
  {
    id: 'photos', title: 'Using Photos', app: 'photos',
    ask: ['open my own photos', 'view pictures', 'upload a picture', 'photos app'],
    text: '**Photos** shows the built-in pictures. **Open your own…** shows pictures from your computer. They stay in this browser tab: they are not uploaded and not saved.',
    related: ['wallpaper', 'privacy'],
  },
  {
    id: 'office', title: 'Writing documents', app: 'office',
    ask: ['write a document', 'write an essay', 'make a spreadsheet', 'use office', 'word or excel here', 'libreoffice', 'something like word', 'edit a text file', 'text editor'],
    text: '**Office** makes documents and spreadsheets and saves them in your Documents folder. **Text Editor** is for plain text files. '
      + 'On an installed Linux you would use LibreOffice, which is free and opens Word, Excel and PowerPoint files.',
    related: ['files-app', 'from-windows'],
  },
  {
    id: 'sound', title: 'Sound and music', app: 'music',
    ask: ['no sound', 'change the volume', 'mute', 'play music', 'music player does not play'],
    text: '**Music Player** has the built-in tunes. The volume is in the panel, next to the clock. No sound? Check that it is not muted there, that the browser tab is not muted, and click once in the page: browsers stay silent until you do.',
    related: ['status'],
  },
  {
    id: 'status', title: 'Battery, network and calendar',
    ask: ['is the battery real', 'network and battery icon', 'open the calendar', 'show the date', 'what time is it', 'clock', 'wifi icon'],
    text: 'Click the status icons in the panel for volume, network and battery, and the clock for a calendar. The connection and battery are your computer’s real ones, as far as your browser tells. Firefox and Safari do not share the battery.',
    related: ['sound', 'desktop-style'],
  },
  {
    id: 'plugins', title: 'Plugins and widgets', app: 'plugins',
    ask: ['what are plugins', 'add a widget to the desktop', 'install a plugin', 'make my own plugin', 'sticky notes on the desktop', 'timer on the desktop', 'remove a plugin'],
    text: 'Open **Plugins** to add small apps, desktop widgets and colour themes, such as Quick Notes, Focus Timer and World Clock. After installing one you can pin its widget. '
      + 'You can import your own package too, up to 256 KB. Install only plugins from people you trust.',
    related: ['desktop-style', 'practice-packages'],
  },
  {
    id: 'fullscreen', title: 'Full screen', app: 'settings',
    ask: ['full screen', 'use the whole screen', 'fullscreen mode', 'hide the browser toolbar', 'remove the address bar', 'exit full screen'],
    text: 'Open **Settings** → **Display** and press **Fullscreen**. Esc leaves it. If the browser refuses, open TuxOS in an ordinary tab of its own.',
    related: ['shortcuts', 'phone'],
  },
  {
    id: 'phone', title: 'TuxOS on a phone',
    ask: ['use tuxos on a phone', 'mobile support', 'kernel panic on phone', 'tablet'],
    text: 'TuxOS is made for a keyboard and a larger screen. On a phone it shows a joke “kernel panic” (nothing is broken) and lets you copy the link for later, or choose **Boot anyway**. Tablets and computers start straight away.',
    related: ['fullscreen', 'account'],
  },
  {
    id: 'vasu', title: 'About Vasu', app: 'settings',
    ask: ['who are you', 'what can you do', 'what are you', 'who is vasu', 'hide vasu', 'what can you help with', 'bring vasu back', 'help me'],
    text: 'I’m Vasu, your Linux teacher. Without AI I answer from a built-in guide: what a command does, how the TuxOS apps and Linux Lab work, and what an error means. '
      + 'You can paste an error message here, too. My answers are looked up in your browser and your question is not sent anywhere. **Hide Vasu** is above; **Settings** has **Show Vasu**.',
    related: ['learn-linux', 'ai', 'shortcuts'],
  },
  {
    id: 'ai', title: 'Turning on AI', app: 'settings',
    ask: ['turn on ai', 'ai is not available', 'add an api key', 'where does my ai key go', 'ai features greyed out', 'chat with ai', 'are you an ai', 'are you chatgpt'],
    text: 'AI is optional and off at first. If **Settings** → **AI** shows a working switch, turn it on, choose a provider and add your own API key. '
      + 'If the switch is greyed out, this server has AI turned off for now. Everything else works without it, and I answer from my own guide.',
    related: ['vasu', 'privacy'],
  },
];
