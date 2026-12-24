import type { Topic } from '../types';

export const SAVING: Topic[] = [
  {
    id: 'saving', title: 'How saving works', app: 'settings',
    ask: ['is my progress saved', 'how is tuxos saved', 'what happens if i close the tab', 'back up my work', 'export a backup', 'save my progress', 'do i have to save manually', 'how often does it save'],
    text: 'TuxOS saves by itself. As a guest, your files, lessons and settings stay in this browser; with an account they are saved on the server. '
      + 'Clearing the browser’s site data deletes a guest save, so keep a copy: **Settings** → **Export backup**. **Linux Lab** saves by itself too, but only in this browser.',
    related: ['restore', 'account', 'lab-save'],
  },
  {
    id: 'progress-missing', title: 'My progress is missing',
    ask: ['progress disappeared', 'my files are gone', 'i had files yesterday', 'lost my lessons', 'my finished lessons are not done anymore', 'everything is empty', 'started from the beginning again', 'tuxos started from scratch', 'my save is missing'],
    text: 'Check these in order. 1) Are you in the same browser and at the same address? A guest save exists only there. 2) Is this a private window? Those forget everything when closed. '
      + '3) Do you have an account? Sign out and sign in with it. 4) Was the browser’s site data cleared? Then only a backup file can bring it back: **Settings** → **Import & backups**, which also lists recovery copies kept in this browser.',
    related: ['restore', 'account', 'lab-save'],
  },
  {
    id: 'restore', title: 'Restoring a backup', app: 'settings',
    ask: ['restore a backup', 'import a save', 'import a backup', 'bring my tuxplore progress', 'load an exported file', 'use my exported backup', 'recovery copy'],
    text: 'Open **Settings** → **Import & backups** and choose your backup or Tuxplore export. You see a preview first, and TuxOS keeps a recovery copy of the current system before changing anything. '
      + 'A TuxOS backup replaces everything; a Tuxplore import is merged. Linux Lab has its own backups.',
    related: ['saving', 'lab-move', 'reset'],
  },
  {
    id: 'account', title: 'Accounts',
    ask: ['create an account', 'do i need an account', 'use tuxos on another computer', 'continue on a different computer', 'sign in', 'sync between computers', 'guest or account', 'log out of tuxos', 'same progress on two devices', 'use tuxos on two computers'],
    text: 'You do not need an account. One lets you continue on another computer. As a guest, use **Settings** → **Save to an account**, or create one on the login screen. '
      + 'Remember the password: there is no reset. Linux Lab sessions are not part of an account and stay in the browser.',
    related: ['forgot-password', 'saving', 'lab-move'],
  },
  {
    id: 'forgot-password', title: 'Forgotten password',
    ask: ['forgot my password', 'lost my password', 'reset my password', 'cannot sign in', 'recover my account', 'wrong password'],
    text: 'Accounts have no password reset, so nobody can recover a forgotten one. Check Caps Lock and any password your browser saved. If you are still signed in somewhere, use **Settings** → **Export backup** there now, '
      + 'then make a new account and import it. `sudo` in the practice **Terminal** never asks for a password.',
    related: ['account', 'restore', 'lab-password'],
  },
  {
    id: 'reset', title: 'Starting over', app: 'settings',
    ask: ['reset tuxos', 'start over', 'erase tuxos and begin again', 'erase everything', 'factory reset', 'broke the system how do i fix it'],
    text: '**Settings** → **Reset whole system** starts fresh. It removes lessons, files, scores and plugins, after making a backup in this browser. '
      + 'To repair one adventure quest, use its own recovery instead. To redo **Linux Lab**, use **Start over** in its ⋯ menu.',
    related: ['restore', 'saving'],
  },
  {
    id: 'privacy', title: 'Your privacy',
    ask: ['is my data private', 'who can see my files', 'where is my data stored', 'does tuxos read my computer files', 'what do you know about me'],
    text: 'As a guest, your files and progress stay in this browser. With an account, your save is stored on the TuxOS server so you can reach it elsewhere, so do not keep secrets in it. '
      + 'TuxOS cannot see your computer’s own files, only ones you pick. **Linux Lab** sessions stay in your browser; its server sees which packages you download. My offline answers send nothing.',
    related: ['safe', 'account', 'ai'],
  },
  {
    id: 'safe', title: 'Is TuxOS safe to try?',
    ask: ['can i break my computer', 'can tuxos damage my computer', 'is it safe', 'is it dangerous to try commands', 'will this change windows', 'can i get a virus', 'what if i run rm -rf', 'damage my real files', 'will this delete windows'],
    text: 'Yes. Everything here happens inside a browser tab. Nothing is installed on your computer and none of its files are touched, so experiment freely. '
      + 'The worst case is a broken practice system, which **Settings** can reset. On a real Linux computer, be careful with `sudo` and `rm`.',
    related: ['privacy', 'reset', 'install-linux'],
  },
  {
    id: 'offline-use', title: 'Using TuxOS without internet',
    ask: ['use tuxos without internet', 'do i need internet to use this', 'does tuxos work offline', 'install tuxos as an app', 'lost my connection', 'my wifi went down'],
    text: 'TuxOS needs a connection to load. If it drops while you are working, what is already open mostly keeps going, and a guest save still works because it is in your browser. '
      + 'Apps you have not opened yet, accounts, **Linux Lab** and web pages need the connection. Wait to reload until it is back.',
    related: ['saving', 'lab-internet'],
  },
];
