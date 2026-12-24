import type { Problem } from './types';

// The first match wins, so put a message before the shorter ones it contains. `source` is relative to the repository.
const LAB = 'apps/web/src/linux-lab/LinuxLab.tsx', STORE = 'apps/api/src/packages.ts', APT = 'modules/apt/src/apt.ts';
const ACCOUNTS = 'apps/web/src/accounts.ts', ACCOUNT_API = 'apps/api/src/accounts.ts', DESKTOP = 'apps/web/src/app.tsx';

export const PROBLEMS: Problem[] = [
  // Linux Lab: starting
  {
    id: 'lab-not-here', match: /linux lab isn.?t available on this server|linux lab: no image/i, source: LAB,
    example: 'Linux Lab isn’t available on this server right now.',
    text: 'This server has no Linux Lab machine installed, so there is nothing for you to fix. The practice **Terminal**, lessons and apps work as usual.',
    related: ['lab-vs-terminal', 'practice-packages'],
  },
  {
    id: 'lab-browser', match: /needs a secure browser with web workers/i, source: LAB,
    example: 'Linux Lab needs a secure browser with Web Workers, Web Locks and compression support.',
    text: 'Your browser lacks something Linux Lab needs, or the page was not opened over `https://`. Use an up-to-date Firefox, Chrome, Edge or Safari in an ordinary window.',
    related: ['linux-lab'],
  },
  {
    id: 'lab-timeout', match: /did not reach its shell within 90 seconds|linux runtime took too long/i, source: LAB,
    example: 'Linux did not reach its shell within 90 seconds.',
    text: 'The machine started too slowly. Close other heavy tabs, keep this one visible and press **Try again**. If it keeps happening, the computer probably has too little free memory. What was kept earlier is untouched.',
    related: ['lab-slow', 'lab-save'],
  },
  {
    id: 'lab-other-tab', match: /linux workspace is open in another tab/i, source: 'apps/web/src/linux-lab',
    example: 'This Linux workspace is open in another tab.',
    text: 'Only one tab can run your Linux Lab machine, so two copies cannot overwrite each other. Close Linux Lab in the other TuxOS tab, then press **Try again** here.',
    related: ['lab-save'],
  },
  {
    id: 'lab-image', match: /linux image is missing, incompatible|ready-made linux machine is invalid/i, source: 'apps/web/src/linux-lab',
    example: 'This Linux image is missing, incompatible, or has an invalid manifest.',
    text: 'The server’s Linux Lab files are damaged or incomplete. Reload the page once. If it stays, only the people running this server can fix it; your saved session is not affected.',
    related: ['lab-vs-terminal'],
  },
  // Linux Lab: saving
  {
    id: 'lab-save-busy', match: /program was still running, so your latest changes/i, source: 'apps/web/src/linux-lab',
    example: 'A program was still running, so your latest changes were not kept.',
    text: 'The window was closed while a program was running that could not be ended, so Linux Lab went back to the moment before it. Next time leave the program first, usually with `q` or `Ctrl+C`.',
    related: ['fullscreen-programs', 'lab-save'],
  },
  {
    id: 'lab-save-size', match: /linux machine has grown too big to keep|saved session exceeds 160 MiB/i, source: 'apps/web/src/linux-lab',
    example: 'Your Linux machine has grown too big to keep.',
    text: 'Linux Lab can keep a machine of up to 160 MB, and yours is bigger. Remove large programs with `sudo apt remove NAME` and `sudo apt autoremove`, delete big files, and the message goes away by itself at the next save. What was kept before is still there.',
    related: ['lab-size-limits'],
  },
  {
    id: 'lab-save-total', match: /reached the 640 MiB limit|no room left to keep your linux machine/i, source: 'apps/web/src/linux-lab',
    example: 'Linux Lab saves in this browser have reached the 640 MiB limit',
    text: 'This browser has no room for another Linux Lab machine. Every TuxOS user of this browser has their own, and they share the space. Download a copy of one you want to keep, then use **Start over** in its ⋯ menu. A full disk causes this too.',
    related: ['lab-move', 'lab-size-limits'],
  },
  {
    id: 'lab-save-timeout', match: /keeping your linux machine took too long|linux stopped unexpectedly/i, source: LAB,
    example: 'Keeping your Linux machine took too long',
    text: 'Your latest changes could not be kept, but everything before them was. Close other heavy tabs and keep this one visible. Removing big programs makes keeping the machine faster.',
    related: ['lab-save', 'lab-size-limits'],
  },
  {
    id: 'lab-import', match: /backup does not contain a compatible linux session|truncated linux session/i, source: 'apps/web/src/linux-lab',
    example: 'This backup does not contain a compatible Linux session.',
    text: 'That file is not a complete Linux Lab backup. Choose the `.tuxlab` file from **Download a copy**, and copy or download it again if it was cut short. A TuxOS backup belongs in **Settings** → **Import & backups** instead. Your current save was not replaced.',
    related: ['lab-move', 'restore'],
  },
  // Linux Lab: packages
  {
    id: 'store-off', match: /online packages are switched off/i, source: STORE,
    example: 'Online packages are switched off.',
    text: 'This server does not offer online packages. The ones that come with Linux Lab still install: nano, cmatrix, tree, jq, git, python3, cowsay, lolcat and neofetch.',
    related: ['lab-install'],
  },
  {
    id: 'store-daily', match: /daily package download limit reached/i, source: STORE,
    example: 'Daily package download limit reached. Try again tomorrow.',
    text: 'Each visitor can download a limited amount of packages a day, and yours is used up. It opens again tomorrow. Everything already installed keeps working, and so do the packages that come with Linux Lab.',
    related: ['lab-install', 'lab-save'],
  },
  {
    id: 'store-rate', match: /too many package requests/i, source: STORE,
    example: 'Too many package requests. Wait a minute and try again.',
    text: 'That was many downloads in a short time. Wait a minute and run the same `apt` command again; it continues where it stopped.',
    related: ['lab-install'],
  },
  {
    id: 'store-too-large', match: /package is too large for linux lab/i, source: STORE,
    example: 'This package is too large for Linux Lab.',
    text: 'A download may be at most 40 MB, and this one is bigger. Look for a smaller alternative with `apt search WORD`; a name ending in `-tiny` or `-minimal` often helps.',
    related: ['lab-size-limits'],
  },
  {
    id: 'store-down', match: /package store could not be reached|debian could not be reached|download from debian|debian sent an unexpected answer|package store is busy/i, source: STORE,
    example: 'Debian could not be reached.',
    text: 'The package could not be downloaded just now. Check your own connection, wait a minute and run the same `sudo apt install` again. Nothing is broken, and the packages that come with Linux Lab install without a download.',
    related: ['lab-install'],
  },
  {
    id: 'store-gone', match: /debian does not have this file/i, source: STORE,
    example: 'Debian does not have this file.',
    text: 'Debian has replaced this package with a newer version, and this server’s list still names the old one. Only the people running the server can refresh it. Try another package meanwhile.',
    related: ['lab-install'],
  },
  {
    id: 'store-only-debian', match: /linux lab can only reach debian packages/i, source: STORE,
    example: 'Linux Lab can only reach Debian packages.',
    text: 'Linux Lab has no general internet access, only Debian’s packages through `apt`. So `curl`, `wget`, `git clone` and `pip install` cannot reach other sites.',
    related: ['lab-internet'],
  },
  // apt, in either terminal
  {
    id: 'apt-no-hint', match: /unable to locate package|has no installation candidate/i, source: APT,
    example: 'E: Unable to locate package',
    text: 'apt does not know a package by that name. Check the spelling, run `sudo apt update` and look with `apt search WORD`. '
      + 'The practice **Terminal** has only a small collection (`apt list` shows it). **Linux Lab** can have thousands, but leaves out ones that need a graphical desktop or too much memory, such as `gcc` or `firefox`.',
    related: ['practice-packages', 'lab-missing-package'],
  },
  {
    id: 'apt-lock', match: /could not open lock file|unable to lock directory|are you root\?/i, source: APT,
    example: 'E: Could not open lock file',
    text: 'Installing software needs administrator rights. Run the same command with `sudo` in front, for example `sudo apt install tree`.',
    related: ['sudo', 'practice-packages'],
  },
  {
    id: 'apt-running', match: /another package operation is running/i, source: APT,
    example: 'E: Another package operation is running.',
    text: 'Another apt command is still waiting, probably in a second Terminal window. Answer its question there with `y` or `n`, or cancel it with `Ctrl+C`, then try again.',
    related: ['practice-packages'],
  },
  {
    id: 'dpkg-interrupted', match: /dpkg was interrupted/i, source: null, example: 'E: dpkg was interrupted, you must manually run \'sudo dpkg --configure -a\'',
    text: 'An installation was stopped halfway. Run `sudo dpkg --configure -a` to finish it, then repeat your `apt` command. This one happens on real computers too.',
    related: ['lab-install'],
  },
  {
    id: 'disk-memory', match: /no space left on device|cannot allocate memory|out of memory|\bkilled\b/i, source: null, example: 'No space left on device',
    text: 'The machine ran out of room. **Linux Lab** has 128 MB of memory, and new files use it too. Remove things you do not need with `sudo apt remove NAME`, run `sudo apt clean`, and close other programs.',
    related: ['lab-size-limits'],
  },
  {
    id: 'sudoers', match: /is not in the sudoers file|incorrect password attempt|sudo: .*password/i, source: null, example: 'sudo: 3 incorrect password attempts',
    text: 'The `sudo` password was not accepted. In Linux Lab it is the separate one chosen when that machine first started, not your TuxOS password. Nothing appears while you type it, so go slowly and press Enter.',
    related: ['lab-password'],
  },
  // Networks and git
  {
    id: 'no-network', match: /could not resolve host|temporary failure (in name resolution|resolving)|network is unreachable|unable to access '?https?:/i, source: 'modules/learn-docker/src',
    example: 'Could not resolve host',
    text: 'Neither terminal can reach websites. The practice **Terminal** reaches only `localhost`, for example a container from the Docker lab. **Linux Lab** reaches only Debian packages through `apt`. On an installed Linux this message means a wrong address or no connection.',
    related: ['lab-internet', 'docker'],
  },
  {
    id: 'git-identity', match: /author identity unknown|please tell me who you are/i, source: 'modules/apt/src/tools/git.ts',
    example: 'Author identity unknown',
    text: 'git signs each commit with a name. Set it once, then commit again:\n`git config --global user.name "Your Name"`\n`git config --global user.email "you@example.com"`\nAny address works here; it is not sent anywhere.',
    related: ['practice-git'],
  },
  {
    id: 'git-repository', match: /not a git repository/i, source: 'modules/apt/src/tools/git.ts',
    example: 'not a git repository',
    text: 'This folder has no git history yet. Go to your project with `cd`, or start one here with `git init`. `pwd` shows where you are.',
    related: ['practice-git', 'navigation'],
  },
  // Docker
  {
    id: 'docker-port', match: /port is already allocated/i, source: 'modules/learn-docker/src',
    example: 'port is already allocated',
    text: 'Another container already uses that port. See it with `docker ps`, stop it with `docker stop NAME`, or choose another number before the colon, such as `-p 8081:80`.',
    related: ['docker'],
  },
  {
    id: 'docker-image', match: /pull access denied|no such image|manifest .*unknown/i, source: 'modules/learn-docker/src',
    example: 'pull access denied for',
    text: 'That image was not found. Check the spelling. The practice Docker has only a small set, such as `nginx`, `redis`, `postgres`, `ubuntu`, `alpine` and `hello-world`.',
    related: ['docker'],
  },
  {
    id: 'docker-container', match: /no such container|container \S+ is not running/i, source: 'modules/learn-docker/src',
    example: 'No such container:',
    text: 'Docker has no running container by that name. `docker ps -a` lists all of them, stopped ones too; copy the name or ID from there. `docker start NAME` starts a stopped one.',
    related: ['docker'],
  },
  // Accounts and saving
  {
    id: 'account-unreachable', match: /account (service|connection) (is )?(not reachable|unavailable)|server is not reachable/i, source: ACCOUNTS,
    example: 'The account service is not reachable.',
    text: 'TuxOS cannot reach its server. Check your connection, then choose **Retry connection** or reload. You can explore as a guest meanwhile. If you have unsaved work, use **Settings** → **Export backup** before reloading.',
    related: ['account', 'saving', 'offline-use'],
  },
  {
    id: 'account-login', match: /wrong (username or )?password/i, source: ACCOUNT_API,
    example: 'Wrong username or password.',
    text: 'The name or the password does not match. Usernames are lowercase; check Caps Lock and any password your browser saved. There is no password reset, so a forgotten password means a new account.',
    related: ['forgot-password', 'account'],
  },
  {
    id: 'account-name', match: /username is taken|usernames are lowercase letters/i, source: ACCOUNT_API,
    example: 'That username is taken.',
    text: 'Choose another username. It may use lowercase letters, digits, `-` and `_`, and must start with a letter. If the name is yours already, sign in instead of creating an account.',
    related: ['account'],
  },
  {
    id: 'save-elsewhere', match: /progress was saved from somewhere else/i, source: ACCOUNT_API,
    example: 'Your progress was saved from somewhere else. Reload to continue.',
    text: 'The same account was used in another tab or on another computer, and its save is newer. To keep what you did here, first use **Settings** → **Export backup**. Then reload to get the newer progress. Use one tab at a time to avoid this.',
    related: ['account', 'restore'],
  },
  {
    id: 'save-newer', match: /needs a newer tuxos release/i, source: ACCOUNT_API,
    example: 'This save needs a newer TuxOS release.',
    text: 'TuxOS was updated while this tab was open. Export a backup in **Settings** if you have new work, then reload the page to get the new version.',
    related: ['saving'],
  },
  {
    id: 'save-large', match: /this save is too large|too large for the account/i, source: ACCOUNT_API,
    example: 'This save is too large.',
    text: 'Your system is bigger than an account can hold. Delete large files you do not need in **Files**, or export a backup and keep using TuxOS as a guest in this browser.',
    related: ['saving', 'files-app'],
  },
  {
    id: 'signed-out', match: /\bnot signed in\b/i, source: ACCOUNT_API,
    example: 'Not signed in.',
    text: 'Your sign-in has ended. Export a backup in **Settings** if you have new work, then sign in again.',
    related: ['account'],
  },
  {
    id: 'session-unsaved', match: /this session has not been saved|could not save and leave/i, source: DESKTOP,
    example: 'This session has not been saved',
    text: 'Your latest changes did not reach storage. Do not close the tab yet: choose **Download backup** first. Then check your connection, and that the browser is not out of space or in a private window, and try again.',
    related: ['saving', 'restore'],
  },
  {
    id: 'private-window', match: /browser would not store the settings?|quota ?exceeded/i, source: 'apps/web/src',
    example: 'This browser would not store the setting (private window?).',
    text: 'The browser refused to store data. That happens in private windows, when site data is blocked, or when the disk is full. Use an ordinary window, and export a backup of anything you want to keep.',
    related: ['saving'],
  },
  {
    id: 'backup-invalid', match: /file is not valid JSON|choose the original exported save|file exceeds 4 MiB/i, source: 'packages',
    example: 'This file is not valid JSON.',
    text: 'That is not a backup TuxOS can read. Choose the original exported file, unchanged; a file opened and saved in another program may be damaged. A `.tuxlab` file belongs in Linux Lab instead. Your current system was not changed.',
    related: ['restore', 'lab-move'],
  },
  // Apps and plugins
  {
    id: 'app-failed', match: /could not open.{0,20}your saved files remain|could not open$/im, source: 'apps/web/src/desktop/AppErrorBoundary.tsx',
    example: 'could not open',
    text: 'The app did not load, usually because the connection dropped or TuxOS was updated. Your files are safe. Press **Retry opening app**; if that fails, export a backup in **Settings** and reload the page.',
    related: ['offline-use', 'saving'],
  },
  {
    id: 'plugin-invalid', match: /plugin package (is not valid json|exceeds 256 kb|is unavailable or invalid)|this package is invalid/i, source: 'packages',
    example: 'Plugin package is not valid JSON.',
    text: 'This plugin file cannot be used. It must be a `.tuxos-plugin.json` package of up to 256 KB. **Plugins** has a working template to compare with. For someone else’s plugin, download it again.',
    related: ['plugins'],
  },
  {
    id: 'plugin-limit', match: /at most 24 plugins|24-plugin limit/i, source: 'packages',
    example: 'You can install at most 24 plugins.',
    text: 'You have the maximum of 24 plugins. Remove one in **Plugins**, then install the new one.',
    related: ['plugins'],
  },
  {
    id: 'fullscreen-blocked', match: /fullscreen is unavailable|browser blocked fullscreen/i, source: 'apps/web/src/desktop/FullscreenControl.tsx',
    example: 'The browser blocked fullscreen.',
    text: 'Open TuxOS in an ordinary browser tab of its own, not inside another page, and press **Fullscreen** again. On a computer, F11 usually does the same.',
    related: ['fullscreen'],
  },
  {
    id: 'no-sound', match: /browser could not play sound/i, source: 'modules/everyday/src',
    example: 'This browser could not play sound.',
    text: 'The browser would not start its sound. Click in the page and press play again, check that the tab is not muted, and try another browser if it stays silent.',
    related: ['sound'],
  },
  {
    id: 'sudo-dialog', match: /type your password to allow this/i, source: 'apps/web/src/tutor/SudoDialog.tsx',
    example: 'Type your password to allow this.',
    text: 'I asked to run something as administrator, and that needs your account password. Type it to allow it, or refuse; saying no is fine.',
    related: ['sudo'],
  },
  // The shell. General messages, so they come last.
  {
    id: 'rm-root', match: /refusing to remove the filesystem root/i, source: 'packages/shell/src',
    example: 'refusing to remove the filesystem root',
    text: 'You asked to delete everything from `/` down. The shell stopped it, as real Linux does. Give `rm` the exact folder you mean, and check it with `ls` first.',
    related: ['safe'],
  },
  {
    id: 'syntax', match: /syntax error/i, source: 'packages/shell/src',
    example: 'syntax error',
    text: 'The shell could not read that line. Look for a missing quote, or for `|`, `&&` or `>` with nothing after it. The practice **Terminal** has no loops, functions or background jobs; those work in **Linux Lab**.',
    related: ['pipes', 'lab-vs-terminal'],
  },
  {
    id: 'not-found', match: /command not found|command '[^']+' not found/i, source: 'packages/shell/src',
    example: 'command not found',
    text: 'The shell knows no command by that name. Check the spelling (Tab completes names), type `help` for the practice commands, or install it with `sudo apt install NAME`. Windows commands have other names: `dir` is `ls`, `copy` is `cp` and `del` is `rm`.',
    related: ['practice-packages', 'simulated'],
  },
  {
    id: 'denied', match: /permission denied|operation not permitted/i, source: null, example: 'Permission denied',
    text: 'Your user is not allowed to do that. `ls -l` shows who owns the file and what they may do. For your own file, `chmod u+x file` makes it runnable; for a system file, put `sudo` in front if you really mean it.',
    related: ['permissions', 'sudo'],
  },
  {
    id: 'no-file', match: /no such file or directory/i, source: null, example: 'No such file or directory',
    text: 'There is nothing at that path. Check where you are with `pwd` and what is there with `ls`. Linux names are case-sensitive, so `Notes.txt` and `notes.txt` differ; Tab completes them exactly. Terminal and Linux Lab have separate files.',
    related: ['navigation'],
  },
  {
    id: 'is-directory', match: /is a directory|omitting directory/i, source: null, example: 'Is a directory',
    text: 'That name is a folder, and the command expected a file. Look inside with `ls NAME`. To copy or delete a whole folder, use `cp -r` or `rm -r`; look before you delete.',
    related: ['navigation', 'files-app'],
  },
];
