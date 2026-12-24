import type { Topic } from '../types';

export const LAB: Topic[] = [
  {
    id: 'linux-lab', title: 'What is Linux Lab?', app: 'linux-lab',
    ask: ['what is linux lab', 'is linux lab a real operating system', 'start linux lab', 'is this real linux', 'real debian machine', 'run a real linux', 'use real linux programs'],
    text: '**Linux Lab** is a real Debian 12 machine running inside your browser, not a simulation. Open it like any terminal and start typing. '
      + 'You are the user `tux`, `sudo` works, and breaking it cannot hurt your computer. Your files and programs are kept by themselves, so just close the window when you are done.',
    related: ['lab-vs-terminal', 'lab-install', 'lab-save'],
  },
  {
    id: 'lab-vs-terminal', title: 'Terminal or Linux Lab?',
    ask: ['difference between terminal and linux lab', 'is linux lab better than the terminal', 'terminal versus linux lab', 'is the terminal real', 'is the terminal simulated', 'two different terminals', 'files in linux lab not in files app', 'do the terminal and linux lab share files'],
    text: '**Terminal** is a practice shell: instant, and it shares its files with the desktop apps. The lessons use it. '
      + '**Linux Lab** is a real Debian machine: slower, with its own separate files. Both keep your work by themselves. '
      + 'If the practice shell cannot do something the Lab can, it offers **Try it in real Linux**.',
    related: ['linux-lab', 'simulated'],
  },
  {
    id: 'lab-install', title: 'Installing in Linux Lab', app: 'linux-lab',
    ask: ['install packages in linux lab', 'which packages does linux lab have', 'apt search in linux lab', 'install vim in linux lab', 'install htop in linux lab', 'installing software in the lab', 'how many packages in linux lab', 'install real program'],
    text: 'In **Linux Lab**, type `sudo apt install NAME` or pick one under **Programs**. Nano, cmatrix, tree, jq, git, python3, cowsay, lolcat and neofetch come with it. '
      + 'If `htop` and `vim` are listed there too, thousands more can be downloaded: find them with `apt search WORD`. '
      + 'Otherwise this server offers only the ones that come with it. Remove one with `sudo apt remove NAME`.',
    related: ['lab-size-limits', 'lab-missing-package', 'lab-where-stored'],
  },
  {
    id: 'lab-where-stored', title: 'Where are packages stored?',
    ask: ['where is an installed package stored', 'where do packages go when installed', 'where is a package saved', 'are installed packages shared with other people', 'who can use a package i download', 'is the package on the server or my computer'],
    text: 'A program you install in **Linux Lab** lives in your own machine, inside your browser, and stays there when you close the window. Nobody else sees it. '
      + 'The server keeps just a shared copy of the downloaded package file, so the next person gets it faster. '
      + 'In the practice **Terminal**, installed programs are part of your normal TuxOS save.',
    related: ['lab-save', 'lab-size-limits'],
  },
  {
    id: 'lab-size-limits', title: 'Linux Lab limits',
    ask: ['how large can a package be', 'package size limit', 'linux lab storage limit', 'how much space does linux lab have', 'linux lab save out of room', 'how much memory ram does linux lab have', 'session too large to save'],
    text: 'In **Linux Lab** a package may take up to 64 MB once unpacked, and 128 MB together with what it needs. A download may be up to 40 MB. '
      + 'The machine has 128 MB of memory. It can be kept while it is under 160 MB compressed: a fresh one is about 25 MB, one with git about 80. '
      + 'If it grows bigger, Linux Lab says so while you can still remove something.',
    related: ['lab-save', 'lab-git'],
  },
  {
    id: 'lab-save', title: 'Saving Linux Lab', app: 'linux-lab',
    ask: ['save linux lab', 'debian files gone after closing', 'save linux lab session', 'keep my linux lab files', 'linux lab lost my files', 'does linux lab save automatically', 'come back to linux lab later', 'will linux lab still be there tomorrow'],
    text: 'You do not need to. **Linux Lab** keeps the whole machine, files and programs included, in this browser a few seconds after each command and again when you close the window. '
      + 'A program that is still running is ended, as in any terminal. Your account does not include the machine, and clearing the browser’s site data deletes it, '
      + 'so for important work use ⋯ → **Download a copy**.',
    related: ['lab-move', 'lab-size-limits', 'saving'],
  },
  {
    id: 'lab-move', title: 'Moving Linux Lab', app: 'linux-lab',
    ask: ['move linux lab to another computer', 'move my debian machine', 'copy linux lab from one computer to another', 'back up linux lab', 'download linux lab save', 'import linux lab backup', 'tuxlab file', 'take linux lab with me on a usb stick', 'linux lab on two computers'],
    text: 'In **Linux Lab**, open the ⋯ menu and choose **Download a copy**. On the other computer, choose **Use a copy…** in the same menu. '
      + 'It replaces the machine there. Treat the file as private: it holds the whole machine.',
    related: ['lab-save', 'restore'],
  },
  {
    id: 'lab-internet', title: 'Internet in Linux Lab',
    ask: ['does linux lab have internet', 'does pip work in linux lab', 'connect linux lab to the internet', 'curl in linux lab', 'ping does not work', 'ping google', 'pip install does not work', 'npm install fails in the lab', 'wget download a file in linux lab', 'could not resolve host'],
    text: '**Linux Lab** can reach only Debian packages, through `apt`, and only where this server offers them. Everything else is closed: `curl`, `wget`, `ping`, `git clone` and `pip install` cannot reach any site. '
      + 'A browser page may not open ordinary network connections, and an open relay would be misused. A machine saved by an older version has no network at all, so use ⋯ → **Start over** for online packages.',
    related: ['lab-install', 'lab-git', 'browser'],
  },
  {
    id: 'lab-git', title: 'Git in Linux Lab',
    ask: ['git in linux lab', 'install git', 'git clone', 'clone a repository from github', 'git push', 'github does not work'],
    text: 'In **Linux Lab**, `sudo apt install git` installs the real git with everything it needs. It takes a few minutes, because the processor is emulated. '
      + '`git init`, `git add`, `git commit` and branches then work. `git clone` and `git push` cannot reach GitHub. '
      + 'To practise the basics quickly, use `sudo apt install git` in the **Terminal** instead.',
    related: ['practice-git', 'lab-size-limits', 'lab-internet'],
  },
  {
    id: 'lab-slow', title: 'Why is Linux Lab slow?',
    ask: ['linux lab is slow', 'linux lab is slow to install', 'installing takes a long time in linux lab', 'apt install is slow', 'speed up linux lab', 'linux lab freezes', 'linux lab stuck loading'],
    text: '**Linux Lab** emulates a whole computer inside a browser tab, so programs run many times slower than on a real one. A small package takes about half a minute, git several minutes. '
      + 'Keep the tab visible, because browsers slow down hidden tabs, and close other heavy tabs. On an installed Linux, the same commands take seconds.',
    related: ['lab-install', 'lab-vs-terminal'],
  },
  {
    id: 'lab-password', title: 'The Linux Lab password',
    ask: ['linux lab password', 'sudo password in linux lab', 'password not showing when typing', 'cannot type password in terminal', 'what is the password for tux'],
    text: 'A normal **Linux Lab** machine asks for no `sudo` password. If yours does, it was set up when that machine first started, and it is separate from your TuxOS account. '
      + 'Linux shows nothing while you type a password, not even dots. That is normal: type it and press Enter. `passwd` changes it.',
    related: ['sudo', 'linux-lab'],
  },
  {
    id: 'lab-missing-package', title: 'A package is not found',
    ask: ['package not available in linux lab', 'cannot install gcc', 'install firefox in linux lab', 'why is this package missing', 'install ffmpeg', 'install blender in the lab', 'install docker in linux lab', 'graphical programs in linux lab'],
    text: '**Linux Lab** leaves out packages that need a graphical desktop, sound, a running service or more memory than it has. That includes `gcc`, `ffmpeg` and `firefox`. '
      + 'Search what is there with `apt search WORD`. On an installed Debian, Ubuntu or Mint the same `apt` command finds all of them.',
    related: ['lab-install', 'lab-size-limits', 'install-linux'],
  },
];
