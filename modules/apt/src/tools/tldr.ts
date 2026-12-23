// tldr: short pages in the style of the tldr project, written for the commands that exist in TuxOS.
import { painter, type Tool } from './shared';

/** Name | what it does, then pairs of lines: what you want, and the command. {{braces}} mark the parts to change. */
const PAGES = `
apt|Install, update and remove programs.
Refresh the list of available programs|sudo apt update
Install a program|sudo apt install {{package}}
Remove a program|sudo apt remove {{package}}
Look for a program|apt search {{word}}
Remove libraries nothing needs any more|sudo apt autoremove
bc|A calculator.
Start it, then type sums|bc
Calculate one sum|echo "{{5 * 3}}" | bc
Get four decimal places|echo "scale=4; {{10 / 3}}" | bc
batcat|Show files with colours and line numbers.
Show a file|batcat {{file}}
Show it without the frame|batcat -p {{file}}
Show only lines 5 to 10|batcat -r {{5:10}} {{file}}
cat|Print files.
Print a file|cat {{file}}
Join two files into a new one|cat {{first}} {{second}} > {{new_file}}
cd|Go to another folder.
Go to a folder|cd {{folder}}
Go up one level|cd ..
Go to your home folder|cd
chmod|Change who may read, change or run a file.
Let yourself run a script|chmod u+x {{script.sh}}
Let everybody read, but only you change|chmod 644 {{file}}
cp|Copy files and folders.
Copy a file|cp {{file}} {{copy}}
Copy a folder with everything in it|cp -r {{folder}} {{copy}}
echo|Print text.
Print a message|echo "{{Hello}}"
Put text in a file|echo "{{Hello}}" > {{file}}
Add a line to a file|echo "{{Hello}}" >> {{file}}
eza|List files with colours.
List the files here|eza
List with sizes and dates|eza -l
Show folders as a tree, two levels deep|eza --tree --level=2
fdfind|Find files by name.
Find names containing a word|fdfind {{word}}
Find files with an extension|fdfind -e {{txt}}
Find only folders|fdfind -t d {{word}}
file|Tell what kind of file something is.
Check a file|file {{file}}
figlet|Write in giant letters.
Write something|figlet {{Hello}}
Centre it|figlet -c {{Hello}}
find|Find files, the classic way.
Find files by name|find . -name "{{*.txt}}"
Find folders|find . -type d -name "{{name}}"
fzf|Pick from a list by typing.
Pick a file|fzf
Pick from any list|{{ls}} | fzf
git|Keep the history of your files.
Start keeping history in this folder|git init
See what changed|git status
Choose changes to keep|git add {{file}}
Save the chosen changes|git commit -m "{{message}}"
See the history|git log --oneline
See changes line by line|git diff
grep|Find lines that contain something.
Find a word in a file|grep {{word}} {{file}}
Ignore capitals|grep -i {{word}} {{file}}
Search a whole folder|grep -r {{word}} {{folder}}
head|Show the start of a file.
Show the first lines|head {{file}}
Show the first 3 lines|head -n 3 {{file}}
htop|See and stop what is running.
Start it|htop
ls|List files.
List the files here|ls
Include hidden files|ls -a
List with sizes and permissions|ls -l
man|Read a command's manual.
Read the manual for a command|man {{command}}
mkdir|Make folders.
Make a folder|mkdir {{folder}}
Make a folder inside new folders|mkdir -p {{one/two/three}}
mv|Move or rename.
Rename a file|mv {{old}} {{new}}
Move a file into a folder|mv {{file}} {{folder}}
nano|Edit text.
Open a file, or start a new one|nano {{file}}
ncdu|See what takes up space.
Check this folder|ncdu
Check another folder|ncdu {{folder}}
pwd|Show where you are.
Print the current folder|pwd
rg|Search inside files.
Search everything here|rg {{word}}
Ignore capitals|rg -i {{word}}
List only the file names|rg -l {{word}}
rm|Delete files for good. There is no recycle bin.
Delete a file|rm {{file}}
Delete a folder with everything in it|rm -r {{folder}}
sort|Sort lines.
Sort a file|sort {{file}}
sudo|Run a command as the administrator.
Run one command|sudo {{command}}
tail|Show the end of a file.
Show the last lines|tail {{file}}
tar|Pack files together.
Pack files|tar -cf {{archive.tar}} {{file1}} {{file2}}
See what is inside|tar -tf {{archive.tar}}
Unpack into a folder|tar -xf {{archive.tar}} -C {{folder}}
tldr|Short examples for commands.
Show examples for a command|tldr {{command}}
List every page|tldr --list
touch|Make an empty file.
Make a file|touch {{file}}
tree|Show folders as a tree.
Show this folder|tree
Go only two levels deep|tree -L 2
unzip|Unpack zip files.
Unpack here|unzip {{archive.zip}}
See what is inside|unzip -l {{archive.zip}}
Unpack into a folder|unzip {{archive.zip}} -d {{folder}}
wc|Count lines, words and letters.
Count the lines in a file|wc -l {{file}}
zip|Pack files into a zip file.
Pack files|zip {{archive.zip}} {{file1}} {{file2}}
Pack a folder|zip -r {{archive.zip}} {{folder}}
`;

interface Page { about: string; examples: [want: string, command: string][] }
export function pages(): Map<string, Page> {
  const found = new Map<string, Page>();
  let page: Page | undefined;
  for (const line of PAGES.trim().split('\n')) {
    const cut = line.indexOf('|'), left = line.slice(0, cut), right = line.slice(cut + 1);
    // Command names are lower-case words; what you want always starts with a capital.
    if (/^[a-z]+$/.test(left)) found.set(left, page = { about: right, examples: [] });
    else page!.examples.push([left, right]);
  }
  return found;
}

export const tldr: Tool = ctx => {
  const all = pages(), names = ctx.args.filter(arg => !arg.startsWith('-')), paint = painter(ctx);
  if (ctx.args.some(arg => ['-l', '--list'].includes(arg))) { ctx.stdout(`${[...all.keys()].join('\n')}\n`); return 0; }
  if (ctx.args.some(arg => ['-u', '--update'].includes(arg))) { ctx.stdout('The pages are built into TuxOS, so they are always up to date.\n'); return 0; }
  if (names.length !== 1) { ctx.stderr('Usage: tldr COMMAND\nTry tldr ls, or tldr --list for every page.\n'); return 1; }
  const name = ({ bat: 'batcat', fd: 'fdfind', ripgrep: 'rg', 'apt-get': 'apt' } as Record<string, string>)[names[0]!] ?? names[0]!, page = all.get(name);
  if (!page) { ctx.stderr(`No tldr entry for ${names[0]}\ntldr --list shows the pages in TuxOS.\n`); return 1; }
  ctx.stdout(`\n${paint(1, name)}\n${page.about}\n\n${page.examples.map(([want, command]) => ` - ${paint(32, `${want}:`)}\n   ${command.split(/(\{\{.*?\}\})/).map(part => (part.startsWith('{{') ? paint(36, part.slice(2, -2)) : paint(31, part))).join('')}\n`).join('\n')}\n`);
  return 0;
};
