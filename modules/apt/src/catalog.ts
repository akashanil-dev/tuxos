import { DESKTOP_PACKAGES } from '@tuxos/sdk';
// The packages this pretend Ubuntu 24.04 ("noble") knows about. Each has the details `apt show` prints; its
// commands are written in TypeScript (programs.ts), since there are no real binaries to unpack.

export interface Package {
  name: string;
  /** Abbreviated packages from the TuxOS teaching repository. */
  practice?: boolean;
  version: string;
  section: string;
  /** main for Canonical-supported packages, universe for community ones; shows in apt's output. */
  component: 'main' | 'universe';
  /** One line for search results and `apt list`. */
  summary: string;
  description: string;
  depends: string[];
  /** Kilobytes on disk once installed, and to download. */
  installedSize: number;
  downloadSize: number;
  homepage?: string;
  /** Commands it puts in /usr/bin. */
  commands: string[];
  /** Other files it installs, with their contents. */
  files?: Record<string, string>;
  /** Installed from the start and kept: removing it would break the system or a course. */
  essential?: boolean;
}

const FORTUNES = [
  'Simplicity is prerequisite for reliability.\n\t\t-- Edsger W. Dijkstra',
  'Talk is cheap. Show me the code.\n\t\t-- Linus Torvalds',
  'The best way to predict the future is to invent it.\n\t\t-- Alan Kay',
  'Programs must be written for people to read, and only incidentally for machines to execute.\n\t\t-- Harold Abelson',
  'Any sufficiently advanced technology is indistinguishable from magic.\n\t\t-- Arthur C. Clarke',
  'First, solve the problem. Then, write the code.\n\t\t-- John Johnson',
  'Read the manual. Then read it again.',
  'There is no place like 127.0.0.1',
];

const desktopPackages: Package[] = DESKTOP_PACKAGES.flatMap(desktop => [
  ...desktop.dependencies.map((name, i): Package => ({
    name, practice: true, version: '1.0-tuxos1', section: 'x11', component: 'universe',
    summary: `${name} — ${desktop.name} component`, description: 'Simulated desktop component from the TuxOS teaching repository.',
    depends: [], installedSize: 12000 + i * 1400, downloadSize: 3200 + i * 400, commands: [],
    files: { [`/usr/share/tuxos/desktop-components/${name}`]: `Simulated ${desktop.name} component: ${name}\n` },
  })),
  { name: desktop.package, practice: true, version: '1.0-tuxos1', section: 'metapackages', component: 'universe',
    summary: `${desktop.name} desktop environment`, description: `Installs the ${desktop.name} experience inside TuxOS. The package list and sizes are simplified for practice.`,
    depends: [...desktop.dependencies], installedSize: 450, downloadSize: 35, commands: [],
    files: { [`/usr/share/${desktop.id === 'hyprland' ? 'wayland-sessions' : 'xsessions'}/tuxos-${desktop.id}.desktop`]: `[Desktop Entry]\nName=${desktop.name} (TuxOS)\nType=Application\nComment=Browser simulation; not a native session executable\n` },
  },
]);
export const CATALOG: Package[] = [
  ...desktopPackages,
  { name: 'lolcat', version: '1.4-tuxos1', section: 'games', component: 'universe', summary: 'colour text with a rainbow', description: 'TuxOS text colour teaching program. Piped and redirected output remains plain text.', depends: [], installedSize: 20, downloadSize: 8, commands: ['lolcat'] },
  {
    name: 'cmatrix', version: '2.0-6', section: 'misc', component: 'universe',
    summary: 'simulates the display from The Matrix',
    description: 'Animated falling characters in your terminal. TuxOS implements a browser version; press Ctrl+C to return to the shell.',
    depends: [], installedSize: 67, downloadSize: 19, commands: ['cmatrix'],
  },
  {
    name: 'tree', version: '2.1.1-2', section: 'utils', component: 'universe',
    summary: 'displays an indented directory tree, in color',
    description: 'Tree is a recursive directory listing command that produces a depth indented listing of files.',
    depends: [], installedSize: 112, downloadSize: 48, homepage: 'https://oldmanprogrammer.net/source.php?dir=projects/tree',
    commands: ['tree'],
  },
  {
    name: 'hello', version: '2.10-3build1', section: 'devel', component: 'main',
    summary: 'example package based on GNU hello',
    description: 'The GNU hello program produces a familiar, friendly greeting. It is the classic first package to install.',
    depends: [], installedSize: 112, downloadSize: 28, homepage: 'https://www.gnu.org/software/hello/',
    commands: ['hello'],
  },
  {
    name: 'cowsay', version: '3.03+dfsg2-8', section: 'games', component: 'universe',
    summary: 'configurable talking cow',
    description: 'Cowsay generates an ASCII picture of a cow saying something provided by the user.',
    depends: ['libtext-charwidth-perl'], installedSize: 93, downloadSize: 18,
    commands: ['cowsay'],
  },
  {
    name: 'libtext-charwidth-perl', version: '0.04-11build3', section: 'perl', component: 'main',
    summary: 'get display widths of characters on the terminal',
    description: 'A Perl module that tells how wide each character is when printed on a terminal.',
    depends: [], installedSize: 34, downloadSize: 9, commands: [],
  },
  {
    name: 'sl', version: '5.02-1', section: 'games', component: 'universe',
    summary: 'Correct you if you type `sl\' by mistake',
    description: 'Sl makes a steam locomotive run across your terminal when you mistype "ls" as "sl".',
    depends: [], installedSize: 60, downloadSize: 13, commands: ['sl'],
  },
  {
    name: 'neofetch', version: '7.1.0-4', section: 'universe/utils', component: 'universe',
    summary: 'Shows Linux System Information with Distribution Logo',
    description: 'Neofetch displays information about your system next to an image of your operating system logo.',
    depends: [], installedSize: 360, downloadSize: 75, homepage: 'https://github.com/dylanaraps/neofetch',
    commands: ['neofetch'],
  },
  {
    name: 'fortune-mod', version: '1:1.99.1-7.3build1', section: 'games', component: 'universe',
    summary: 'provides fortune cookies on demand',
    description: 'The fortune program prints a random, hopefully interesting, adage. Its sayings come from fortune packages such as fortunes-min.',
    depends: ['fortunes-min', 'librecode0'], installedSize: 89, downloadSize: 24,
    commands: ['fortune'],
  },
  {
    name: 'fortunes-min', version: '1:1.99.1-7.3build1', section: 'games', component: 'universe',
    summary: 'Data files containing fortune cookies',
    description: 'A small set of sayings for the fortune program.',
    depends: [], installedSize: 154, downloadSize: 50, commands: [],
    files: { '/usr/share/games/fortunes/fortunes': `${FORTUNES.join('\n%\n')}\n` },
  },
  {
    name: 'librecode0', version: '3.6-26', section: 'libs', component: 'main',
    summary: 'Shared library on which recode is based',
    description: 'A library for converting text between character sets, used by fortune.',
    depends: [], installedSize: 541, downloadSize: 159, commands: [],
  },
  {
    name: 'jq', version: '1.7.1-3build1', section: 'utils', component: 'main',
    summary: 'lightweight and flexible command-line JSON processor',
    description: 'jq is like sed for JSON data: it slices, filters and transforms structured data. This TuxOS jq knows the basic filters: . .key .[n] .[] keys length.',
    depends: ['libjq1', 'libonig5'], installedSize: 102, downloadSize: 65, homepage: 'https://jqlang.github.io/jq/',
    commands: ['jq'],
  },
  {
    name: 'libjq1', version: '1.7.1-3build1', section: 'libs', component: 'main',
    summary: 'lightweight and flexible command-line JSON processor - shared library',
    description: 'The library that does jq\'s work.', depends: ['libonig5'], installedSize: 414, downloadSize: 141, commands: [],
  },
  {
    name: 'libonig5', version: '6.9.9-1build1', section: 'libs', component: 'main',
    summary: 'regular expressions library',
    description: 'Oniguruma, a regular expressions library used by jq.', depends: [], installedSize: 627, downloadSize: 172, commands: [],
  },
  // Names, versions, sizes and dependencies as in Ubuntu 24.04. Libraries that every real system already has are left out.
  { name: 'figlet', version: '2.2.5-3', section: 'universe/text', component: 'universe', summary: 'Make large character ASCII banners out of ordinary text',
    description: 'Turns ordinary text into big letters. Try figlet Hello, or figlet -c to centre it.',
    depends: [], installedSize: 734, downloadSize: 130, homepage: 'http://www.figlet.org/', commands: ['figlet'] },
  { name: 'toilet', version: '0.3-1.4build1', section: 'universe/text', component: 'universe', summary: 'display large colourful characters in text mode',
    description: 'Like figlet, with colour. Try toilet --gay Linux for a rainbow, or toilet --metal Linux.',
    depends: ['libcaca0', 'toilet-fonts'], installedSize: 47, downloadSize: 11, commands: ['toilet'] },
  { name: 'toilet-fonts', version: '0.3-1.4build1', section: 'universe/text', component: 'universe', summary: 'collection of TOIlet fonts',
    description: 'Collection of TOIlet fonts.',
    depends: [], installedSize: 782, downloadSize: 695, commands: [] },
  { name: 'libcaca0', version: '0.99.beta20-4build2', section: 'libs', component: 'main', summary: 'colour ASCII art library',
    description: 'Colour ASCII art library.',
    depends: ['libncursesw6', 'libslang2'], installedSize: 885, downloadSize: 203, homepage: 'http://caca.zoy.org/wiki/libcaca', commands: [] },
  { name: 'libslang2', version: '2.3.3-3build2', section: 'libs', component: 'main', summary: 'S-Lang programming library - runtime version',
    description: 'S-Lang programming library - runtime version.',
    depends: [], installedSize: 2376, downloadSize: 494, homepage: 'http://www.jedsoft.org/slang/', commands: [] },
  { name: 'libncurses6', version: '6.4+20240113-1ubuntu2', section: 'libs', component: 'main', summary: 'shared libraries for terminal handling',
    description: 'Shared libraries for terminal handling.',
    depends: [], installedSize: 336, downloadSize: 109, homepage: 'https://invisible-island.net/ncurses/', commands: [] },
  { name: 'libncursesw6', version: '6.4+20240113-1ubuntu2', section: 'libs', component: 'main', summary: 'shared libraries for terminal handling (wide character support)',
    description: 'Shared libraries for terminal handling (wide character support).',
    depends: [], installedSize: 422, downloadSize: 144, homepage: 'https://invisible-island.net/ncurses/', commands: [] },
  { name: 'boxes', version: '2.2.1-1', section: 'universe/text', component: 'universe', summary: 'textmode box- and comment drawing filter',
    description: 'Draws a box around text you pipe in. Try echo Hello | boxes -d cat, or boxes -l for all designs.',
    depends: ['libpcre2-32-0', 'libunistring5'], installedSize: 287, downloadSize: 65, homepage: 'https://boxes.thomasjensen.com/', commands: ['boxes'] },
  { name: 'libunistring5', version: '1.1-2build1', section: 'libs', component: 'main', summary: 'Unicode string library for C',
    description: 'Unicode string library for C.',
    depends: [], installedSize: 1757, downloadSize: 522, homepage: 'https://www.gnu.org/software/libunistring/', commands: [] },
  { name: 'libpcre2-32-0', version: '10.42-4ubuntu2', section: 'libs', component: 'main', summary: 'New Perl Compatible Regular Expression Library - 32 bit runtime files',
    description: 'New Perl Compatible Regular Expression Library - 32 bit runtime files.',
    depends: [], installedSize: 554, downloadSize: 192, homepage: 'https://pcre.org/', commands: [] },
  { name: 'nyancat', version: '1.5.2-0.2', section: 'universe/misc', component: 'universe', summary: 'Animated terminal Nyancat',
    description: 'A cat flies through space, leaving a rainbow. Press q to stop.',
    depends: [], installedSize: 77, downloadSize: 15, homepage: 'https://github.com/klange/nyancat', commands: ['nyancat'] },
  { name: 'cbonsai', version: '1.3.1-1', section: 'universe/games', component: 'universe', summary: 'terminal-based bonsai tree generator',
    description: 'Grows a new random bonsai tree every time. Add -l to watch it grow.',
    depends: ['libncursesw6'], installedSize: 44, downloadSize: 13, homepage: 'https://gitlab.com/jallbrit/cbonsai', commands: ['cbonsai'] },
  { name: 'bsdgames', version: '2.17-33', section: 'universe/games', component: 'universe', summary: 'collection of classic textual unix games',
    description: 'Small classics from the early Unix days. TuxOS includes hangman, worm, rain, morse, pig and rot13.',
    depends: ['wamerican', 'libncurses6'], installedSize: 1854, downloadSize: 677, commands: ['hangman', 'worm', 'rain', 'morse', 'pig', 'rot13'] },
  { name: 'wamerican', version: '2020.12.07-2', section: 'text', component: 'main', summary: 'American English dictionary words for /usr/share/dict',
    description: 'American English dictionary words for /usr/share/dict.',
    depends: [], installedSize: 1004, downloadSize: 230, homepage: 'http://wordlist.sourceforge.net/', commands: [] },
  { name: 'bat', version: '0.24.0-1build1', section: 'universe/utils', component: 'universe', summary: 'cat(1) clone with syntax highlighting and git integration',
    description: 'Shows files with line numbers and colours. Ubuntu names the command batcat, because another package already uses bat.',
    depends: ['libgit2-1.7'], installedSize: 5219, downloadSize: 2278, homepage: 'https://github.com/sharkdp/bat', commands: ['batcat'] },
  { name: 'eza', version: '0.18.2-1', section: 'universe/utils', component: 'universe', summary: 'Modern replacement for ls',
    description: 'Lists files with colours, icons and a tree view. Try eza -l or eza --tree.',
    depends: ['libgit2-1.7'], installedSize: 1142, downloadSize: 449, homepage: 'https://github.com/eza-community/eza', commands: ['eza'] },
  { name: 'libgit2-1.7', version: '1.7.2+ds-1ubuntu3', section: 'libs', component: 'main', summary: 'low-level Git library',
    description: 'Low-level Git library.',
    depends: ['libhttp-parser2.9'], installedSize: 1237, downloadSize: 516, homepage: 'https://libgit2.github.com/', commands: [] },
  { name: 'libhttp-parser2.9', version: '2.9.4-6build1', section: 'libs', component: 'main', summary: 'parser for HTTP messages written in C',
    description: 'Parser for HTTP messages written in C.',
    depends: [], installedSize: 66, downloadSize: 21, homepage: 'https://github.com/joyent/http-parser', commands: [] },
  { name: 'ripgrep', version: '14.1.0-1', section: 'universe/utils', component: 'universe', summary: 'Recursively searches directories for a regex pattern',
    description: 'Searches the files in a folder and everything below it. The command is rg.',
    depends: [], installedSize: 5210, downloadSize: 1515, homepage: 'https://github.com/BurntSushi/ripgrep', commands: ['rg'] },
  { name: 'fd-find', version: '9.0.0-1', section: 'universe/utils', component: 'universe', summary: 'Simple, fast and user-friendly alternative to find',
    description: 'Finds files by part of their name. Ubuntu names the command fdfind, because another package already uses fd.',
    depends: [], installedSize: 3382, downloadSize: 1323, homepage: 'https://github.com/sharkdp/fd', commands: ['fdfind'] },
  { name: 'tldr', version: '0.9.2-5', section: 'universe/doc', component: 'universe', summary: 'Haskell tldr client (transitional package)',
    description: 'Short, practical examples for common commands. Try tldr tar.',
    depends: ['tldr-hs'], installedSize: 15, downloadSize: 2, homepage: 'https://github.com/psibi/tldr-hs#readme', commands: ['tldr'] },
  { name: 'tldr-hs', version: '0.9.2-5', section: 'universe/doc', component: 'universe', summary: 'Haskell tldr client',
    description: 'Haskell tldr client.',
    depends: [], installedSize: 26805, downloadSize: 4514, homepage: 'https://github.com/psibi/tldr-hs#readme', commands: [] },
  { name: 'bc', version: '1.07.1-3ubuntu4', section: 'math', component: 'main', summary: 'GNU bc arbitrary precision calculator language',
    description: 'A calculator with as many digits as you like. Type bc and then a sum, or echo "2^100" | bc.',
    depends: ['libreadline8t64'], installedSize: 213, downloadSize: 83, homepage: 'https://www.gnu.org/software/bc/', commands: ['bc'] },
  { name: 'libreadline8t64', version: '8.2-4build1', section: 'libs', component: 'main', summary: 'GNU readline and history libraries, run-time libraries',
    description: 'GNU readline and history libraries, run-time libraries.',
    depends: ['readline-common'], installedSize: 467, downloadSize: 149, homepage: 'https://tiswww.case.edu/php/chet/readline/rltop.html', commands: [] },
  { name: 'readline-common', version: '8.2-4build1', section: 'utils', component: 'main', summary: 'GNU readline and history libraries, common files',
    description: 'GNU readline and history libraries, common files.',
    depends: [], installedSize: 77, downloadSize: 55, homepage: 'https://tiswww.case.edu/php/chet/readline/rltop.html', commands: [] },
  { name: 'file', version: '1:5.45-3build1', section: 'utils', component: 'main', summary: 'Recognize the type of data in a file using "magic" numbers',
    description: 'Looks inside a file to tell what it is, whatever its name says.',
    depends: ['libmagic1t64'], installedSize: 63, downloadSize: 21, homepage: 'https://www.darwinsys.com/file/', commands: ['file'] },
  { name: 'libmagic1t64', version: '1:5.45-3build1', section: 'libs', component: 'main', summary: 'Recognize the type of data in a file using "magic" numbers - library',
    description: 'Recognize the type of data in a file using "magic" numbers - library.',
    depends: ['libbz2-1.0', 'libmagic-mgc'], installedSize: 211, downloadSize: 85, homepage: 'https://www.darwinsys.com/file/', commands: [] },
  { name: 'libmagic-mgc', version: '1:5.45-3build1', section: 'libs', component: 'main', summary: 'File type determination library using "magic" numbers (compiled magic file)',
    description: 'File type determination library using "magic" numbers (compiled magic file).',
    depends: [], installedSize: 8335, downloadSize: 300, homepage: 'https://www.darwinsys.com/file/', commands: [] },
  { name: 'zip', version: '3.0-13build1', section: 'utils', component: 'main', summary: 'Archiver for .zip files',
    description: 'Packs files into a .zip archive. TuxOS uses its own archive format, for practice only.',
    depends: ['libbz2-1.0'], installedSize: 536, downloadSize: 171, homepage: 'https://infozip.sourceforge.net/Zip.html', commands: ['zip'] },
  { name: 'unzip', version: '6.0-28ubuntu4', section: 'utils', component: 'main', summary: 'De-archiver for .zip files',
    description: 'Lists and unpacks .zip archives made with zip.',
    depends: ['libbz2-1.0'], installedSize: 375, downloadSize: 170, homepage: 'https://infozip.sourceforge.net/UnZip.html', commands: ['unzip'] },
  { name: 'libbz2-1.0', version: '1.0.8-5.1', section: 'libs', component: 'main', summary: 'high-quality block-sorting file compressor library - runtime',
    description: 'High-quality block-sorting file compressor library - runtime.',
    depends: [], installedSize: 95, downloadSize: 33, homepage: 'https://sourceware.org/bzip2/', commands: [] },
  { name: 'htop', version: '3.3.0-4build1', section: 'utils', component: 'main', summary: 'interactive processes viewer',
    description: 'Shows what is running, and lets you sort and stop processes. The load figures are simulated in TuxOS.',
    depends: ['libncursesw6', 'libnl-3-200', 'libnl-genl-3-200'], installedSize: 424, downloadSize: 166, homepage: 'https://htop.dev/', commands: ['htop'] },
  { name: 'libnl-3-200', version: '3.7.0-0.3build1', section: 'libs', component: 'main', summary: 'library for dealing with netlink sockets',
    description: 'Library for dealing with netlink sockets.',
    depends: [], installedSize: 172, downloadSize: 54, homepage: 'http://www.infradead.org/~tgr/libnl/', commands: [] },
  { name: 'libnl-genl-3-200', version: '3.7.0-0.3build1', section: 'libs', component: 'main', summary: 'library for dealing with netlink sockets - generic netlink',
    description: 'Library for dealing with netlink sockets - generic netlink.',
    depends: ['libnl-3-200'], installedSize: 53, downloadSize: 11, homepage: 'http://www.infradead.org/~tgr/libnl/', commands: [] },
  { name: 'btop', version: '1.3.0-1', section: 'universe/utils', component: 'universe', summary: 'Modern and colorful command line resource monitor that shows usage and stats',
    description: 'A colourful system monitor with graphs. The load figures are simulated in TuxOS.',
    depends: [], installedSize: 1582, downloadSize: 553, homepage: 'https://github.com/aristocratos/btop', commands: ['btop'] },
  { name: 'bashtop', version: '0.9.25-1', section: 'universe/utils', component: 'universe', summary: 'Resource monitor that shows usage and stats',
    description: 'The original of btop, written entirely in Bash. The load figures are simulated in TuxOS.',
    depends: ['gawk'], installedSize: 249, downloadSize: 54, homepage: 'https://github.com/aristocratos/bashtop', commands: ['bashtop'] },
  { name: 'gawk', version: '1:5.2.1-2build3', section: 'interpreters', component: 'main', summary: 'GNU awk, a pattern scanning and processing language',
    description: 'GNU awk, a pattern scanning and processing language.',
    depends: [], installedSize: 1000, downloadSize: 451, homepage: 'https://www.gnu.org/software/gawk/', commands: [] },
  { name: 'bpytop', version: '1.0.68-2', section: 'universe/utils', component: 'universe', summary: 'Resource monitor that shows usage and stats',
    description: 'The Python version that came between bashtop and btop. The load figures are simulated in TuxOS.',
    depends: ['python3-psutil'], installedSize: 277, downloadSize: 61, homepage: 'https://github.com/aristocratos/bpytop', commands: ['bpytop'] },
  { name: 'python3-psutil', version: '5.9.8-2build2', section: 'python', component: 'main', summary: 'module providing convenience functions for managing processes (Python3)',
    description: 'Module providing convenience functions for managing processes (Python3).',
    depends: [], installedSize: 1139, downloadSize: 190, homepage: 'https://github.com/giampaolo/psutil', commands: [] },
  { name: 'bastet', version: '0.43-7build1', section: 'universe/games', component: 'universe', summary: 'ncurses Tetris clone with a bastard algorithm',
    description: 'Falling blocks with a mean streak: it works out which piece would help you least, and usually sends that one.',
    depends: ['libboost-program-options1.83.0', 'libncurses6'], installedSize: 209, downloadSize: 73, homepage: 'http://fph.altervista.org/prog/bastet.shtml', commands: ['bastet'] },
  { name: 'libboost-program-options1.83.0', version: '1.83.0-2.1ubuntu3', section: 'libs', component: 'main', summary: 'program options library for C++',
    description: 'Program options library for C++.',
    depends: [], installedSize: 2403, downloadSize: 312, homepage: 'http://www.boost.org/libs/program_options/', commands: [] },
  { name: 'ninvaders', version: '0.1.1-5', section: 'universe/games', component: 'universe', summary: 'A space invaders-like game using ncurses',
    description: 'Defend Earth from rows of aliens in your terminal.',
    depends: ['libncurses6'], installedSize: 55, downloadSize: 15, commands: ['ninvaders'] },
  { name: 'ncdu', version: '1.19-0.1', section: 'universe/admin', component: 'universe', summary: 'ncurses disk usage viewer',
    description: 'Shows which folders take up the most space. Browse with the arrow keys.',
    depends: ['libncursesw6'], installedSize: 114, downloadSize: 49, homepage: 'https://dev.yorhel.nl/ncdu/', commands: ['ncdu'] },
  { name: 'fzf', version: '0.44.1-1', section: 'universe/utils', component: 'universe', summary: 'general-purpose command-line fuzzy finder',
    description: 'Type a few letters to narrow down any list, then press Enter to pick. Try ls | fzf.',
    depends: [], installedSize: 3627, downloadSize: 1272, homepage: 'https://github.com/junegunn/fzf', commands: ['fzf'] },
  { name: 'git', version: '1:2.43.0-1ubuntu7', section: 'vcs', component: 'main', summary: 'fast, scalable, distributed revision control system',
    description: 'Keeps the history of your files. TuxOS includes init, status, add, commit, log, diff, restore and config.',
    depends: ['libcurl3t64-gnutls', 'liberror-perl', 'git-man'], installedSize: 21684, downloadSize: 3587, homepage: 'https://git-scm.com/', commands: ['git'] },
  { name: 'git-man', version: '1:2.43.0-1ubuntu7', section: 'vcs', component: 'main', summary: 'fast, scalable, distributed revision control system (manual pages)',
    description: 'Fast, scalable, distributed revision control system (manual pages).',
    depends: [], installedSize: 2161, downloadSize: 1072, homepage: 'https://git-scm.com/', commands: [] },
  { name: 'liberror-perl', version: '0.17029-2', section: 'perl', component: 'main', summary: 'Perl module for error/exception handling in an OO-ish way',
    description: 'Perl module for error/exception handling in an OO-ish way.',
    depends: [], installedSize: 69, downloadSize: 25, homepage: 'https://metacpan.org/release/Error', commands: [] },
  { name: 'libcurl3t64-gnutls', version: '8.5.0-2ubuntu10', section: 'libs', component: 'main', summary: 'easy-to-use client-side URL transfer library (GnuTLS flavour)',
    description: 'Easy-to-use client-side URL transfer library (GnuTLS flavour).',
    depends: [], installedSize: 905, downloadSize: 324, homepage: 'https://curl.se/', commands: [] },
];

/** What a fresh system has installed. The commands come with the system (or, for Docker, with Learn Docker). */
export const BASE: Package[] = [
  { name: 'base-files', version: '13ubuntu10', section: 'admin', component: 'main', summary: 'Debian base system miscellaneous files', description: 'The basic filesystem layout of the system.', depends: [], installedSize: 404, downloadSize: 70, commands: [], essential: true },
  { name: 'bash', version: '5.2.21-2ubuntu4', section: 'shells', component: 'main', summary: 'GNU Bourne Again SHell', description: 'The shell you type commands into.', depends: ['base-files'], installedSize: 1708, downloadSize: 794, commands: [], essential: true },
  { name: 'coreutils', version: '9.4-3ubuntu6', section: 'utils', component: 'main', summary: 'GNU core utilities', description: 'The basic file, shell and text manipulation utilities: ls, cp, mv, cat, head, sort...', depends: [], installedSize: 7136, downloadSize: 1413, commands: [], essential: true },
  { name: 'grep', version: '3.11-4build1', section: 'utils', component: 'main', summary: 'GNU grep, egrep and fgrep', description: 'Searches text for lines that match a pattern.', depends: [], installedSize: 1264, downloadSize: 409, commands: [], essential: true },
  { name: 'sudo', version: '1.9.15p5-3ubuntu5', section: 'admin', component: 'main', summary: 'Provide limited super user privileges to specific users', description: 'Runs a command as root.', depends: [], installedSize: 3856, downloadSize: 947, commands: [], essential: true },
  { name: 'docker.io', version: '24.0.7-0ubuntu4', section: 'universe/admin', component: 'universe', summary: 'Linux container runtime', description: 'Docker runs applications in containers. TuxOS keeps it installed for the Learn Docker course.', depends: [], installedSize: 108000, downloadSize: 29000, homepage: 'https://www.docker.com/community-edition', commands: [], essential: true },
];

export const ALL: Package[] = [...BASE, ...CATALOG];

export function findPackage(name: string): Package | undefined {
  return ALL.find((pkg) => pkg.name === name);
}

/** The package that puts this command in /usr/bin, if it is one of ours. */
export function packageForCommand(command: string): Package | undefined {
  return CATALOG.find((pkg) => pkg.commands.includes(command));
}
