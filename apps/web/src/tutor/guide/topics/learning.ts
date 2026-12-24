import type { Topic } from '../types';

export const LEARNING: Topic[] = [
  {
    id: 'learn-linux', title: 'Where to start learning', app: 'learn-linux',
    ask: ['start learning linux', 'linux lessons', 'teach me linux', 'i am new to linux', 'i am a beginner', 'first steps for a beginner', 'i know nothing about linux', 'where do i begin', 'hint in a lesson', 'stuck on a lesson', 'show the answer to a task', 'linux course'],
    text: 'Open **Learn Linux**: 34 short lessons that teach one command at a time and check each task in its own terminal. In a lesson, type `/hint` for a nudge, `/task` to see the task again and `/answer` for the solution. '
      + 'Prefer a story? Start **Tux’s Adventure**.',
    related: ['adventure-about', 'games', 'docker'],
  },
  {
    id: 'adventure-about', title: 'Tux’s Adventure', app: 'learn-adventure',
    ask: ['what is tux adventure', 'how many quests', 'how does the adventure work', 'start the adventure'],
    text: '**Tux’s Adventure** has ten quests played in an ordinary **Terminal**. Prepare a quest’s files in the app, then solve it with real commands. Type `hint` for help. If you delete something you need, the app can recover the practice files.',
    related: ['learn-linux', 'games'],
  },
  {
    id: 'games', title: 'Games and puzzles', app: 'play',
    ask: ['play a game', 'which games are there', 'pipe dream', 'chmod arcade', 'know your distro', 'something fun', 'achievements'],
    text: '**Play** collects them. **Pipe Dream** builds pipelines from blocks, **chmod Arcade** trains permissions and **Know Your Distro** is a quiz about Linux families. '
      + 'There are terminal games too: `sudo apt install bastet` or `ninvaders`. **Achievements** shows what you have discovered.',
    related: ['adventure-about', 'practice-packages'],
  },
  {
    id: 'docker', title: 'Docker', app: 'learn-docker',
    ask: ['what is docker', 'learn docker', 'what is a container', 'docker images', 'run a container', 'run nginx', 'docker lesson'],
    text: 'Open **Learn Docker** for a guided lab. A container is a running copy of an image: `docker run -d -p 8080:80 nginx` starts one, `docker ps` lists them, `docker logs` shows their output and `docker stop` stops them. '
      + 'Here Docker is simulated, with a small set of images.',
    related: ['learn-linux', 'simulated'],
  },
  {
    id: 'practice-packages', title: 'Programs to install in Terminal', app: 'software',
    ask: ['install software', 'install a program in the terminal', 'uninstall a program', 'apt install', 'add more programs with apt', 'fun terminal programs', 'cool terminal stuff', 'which packages can i install', 'software shop', 'how does apt work'],
    text: 'Software comes in packages. First `sudo apt update` fetches the package lists, then `sudo apt install cowsay` installs one and `sudo apt remove cowsay` removes it. `apt list` shows them all. '
      + 'Try `sl`, `cmatrix`, `neofetch`, `htop`, `btop`, `figlet`, `cbonsai`, `ninvaders`, `fzf` or `git`. The **Software** app installs the same ones with a click. They are practice versions; real ones are in **Linux Lab**.',
    related: ['fullscreen-programs', 'lab-install', 'package-practice'],
  },
  {
    id: 'practice-git', title: 'Git in the Terminal',
    ask: ['use git in the terminal', 'git commit', 'git branch', 'learn git', 'git remote', 'make a git repository'],
    text: 'In **Terminal**, run `sudo apt install git`. It covers the local basics: `git init`, `status`, `add`, `commit`, `log`, `diff`, `restore`, `rm` and `config`. It has no branches or remotes. '
      + 'Before your first commit, set `git config --global user.name "Your Name"` and `user.email`. Any address works; it stays here.',
    related: ['lab-git', 'practice-packages'],
  },
  {
    id: 'fullscreen-programs', title: 'Leaving a program',
    ask: ['quit htop', 'stop a running command', 'exit cmatrix', 'close a program in the terminal', 'terminal does not respond', 'ctrl c does nothing', 'cancel a command', 'terminal is stuck'],
    text: 'Press `q`; it leaves most full-screen programs, such as `htop`, `btop` and the games. If that does nothing, press `Esc`, then `Ctrl+C`, which interrupts almost any command. The **Terminal** also has a **Stop command** button. Vim is different: `Esc`, then `:q!` and Enter.',
    related: ['editors', 'shortcuts'],
  },
  {
    id: 'package-practice', title: 'Fedora and Arch packages', app: 'package-practice',
    ask: ['pacman', 'dnf', 'fedora packages', 'arch linux packages', 'package practice', 'other package managers'],
    text: 'Open **Package Practice**, or type `pkg-lab fedora` or `pkg-lab arch` to choose a separate exercise. Try `sudo dnf install cowsay` or `sudo pacman -S cowsay`, then `pkg-lab run cowsay hello`. '
      + 'The desktop keeps using apt; each exercise has its own package record. `pkg-lab leave` exits the exercise.',
    related: ['practice-packages', 'choose-distro'],
  },
  {
    id: 'simulated', title: 'What is TuxOS?', app: 'about',
    ask: ['what is tuxos', 'what is this website', 'is this a virtual machine', 'is tuxos a virtual machine', 'is tuxos a real operating system', 'why are some commands missing', 'not all commands work', 'is this a simulation', 'is this real or fake', 'command does not exist here', 'tuxos limitations'],
    text: 'TuxOS is a Linux desktop you can try in a browser. The desktop, **Terminal** and lessons are a careful simulation, so they start at once and cannot do damage, but they know only the common commands and options. '
      + '**Linux Lab** is the real thing: a Debian machine. `help` in the Terminal lists every practice command.',
    related: ['lab-vs-terminal', 'linux-lab', 'install-linux'],
  },
  {
    id: 'permissions', title: 'File permissions', app: 'chmod-arcade',
    ask: ['file permissions', 'make a script executable', 'what does chmod 644 mean', 'chmod numbers 755 644 600', 'rwx meaning', 'make a file executable', 'read only file', 'who owns a file', 'octal permissions'],
    text: 'Every file has three sets of permissions: for its **owner**, its **group** and **everyone else**. Each set is `r` (read, 4), `w` (write, 2) and `x` (execute, 1). `ls -l` shows them, e.g. `-rw-r--r--`. '
      + 'Change them with `chmod`: `chmod 600 file` (owner reads and writes, nobody else), `chmod 755 script.sh` (everyone may run it, only you may change it), `chmod u+x script.sh` (you may run it). **chmod Arcade** is a good way to practise.',
    related: ['sudo', 'games'],
  },
  {
    id: 'sudo', title: 'root and sudo',
    ask: ['what is sudo', 'what is root', 'administrator rights', 'run as admin', 'superuser', 'when to use sudo'],
    text: '`root` is the administrator and may change anything. Your own user can’t touch system files such as `/etc/shadow`, which keeps mistakes contained. Put `sudo` in front of a command to run it as root, e.g. `sudo apt install tree`, and only when it is really needed.',
    related: ['permissions', 'lab-password'],
  },
  {
    id: 'navigation', title: 'Moving between folders',
    ask: ['where am i', 'change directory', 'which folder am i in', 'go up a folder', 'go to my home folder', 'what is a path', 'list files in a folder', 'where am i in the terminal', 'go back to previous folder'],
    text: '`pwd` prints the folder you are in, `ls` lists what is there and `cd name` moves into a folder (`cd ..` goes up, `cd` alone goes home, `cd -` goes back). Paths starting with `/` start at the top of the filesystem. Press Tab to complete names.',
    related: ['files-app', 'learn-linux'],
  },
  {
    id: 'pipes', title: 'Pipes and saving output', app: 'pipe-dream',
    ask: ['what is a pipe', 'redirect output to a file', 'save output in a file', 'send output to another command', 'connect commands', 'difference between > and >>', 'pipe symbol', 'search text with grep'],
    text: '`|` sends one command’s output into the next: `ls -l | grep txt`. `>` writes output to a file, replacing it, and `>>` adds to the end: `echo hi > notes.txt`. `&&` runs the next command only if the first worked. **Pipe Dream** turns this into a puzzle.',
    related: ['navigation', 'games'],
  },
  {
    id: 'editors', title: 'nano and Vim',
    ask: ['exit vim', 'quit nano', 'save in vim', 'save in nano', 'edit a file in the terminal', 'use vim', 'stuck in vi', 'terminal editor'],
    text: 'The teaching editors use the same files as **Text Editor**. In nano, edit normally, then Ctrl+O saves and Ctrl+X exits; visible buttons work too. In Vim, press i to insert, Esc for normal mode, then `:wq` and Enter to save and exit. `:q!` discards changes. Unsaved buffers ask before closing the window.',
    related: ['fullscreen-programs', 'office'],
  },
];
