// When the practice shell reaches its limits, decide whether the real machine in Linux Lab could run the same line.
// Only offer what works there: sending someone from one "command not found" to another would be worse than no offer.

/** Shell words and programs in the Lab's Debian image. `npm run linux-lab:test` checks them against the machine. */
export const LAB_COMMANDS = ('[ alias apt apt-cache apt-get arch awk base32 base64 basename bash bg cat cd chgrp chmod chown cksum cmatrix '
  + 'cmp comm command cp csplit cut dash date dd declare df diff dir dirname dpkg dpkg-query du echo egrep env eval exec expand export '
  + 'expr factor false fg fgrep find flock fmt fold getent getopt grep groups gunzip gzip hash head help history hostname id '
  + 'jobs join kill last let ln local locale logger ls lsblk lscpu lsmem mawk md5sum mkdir mkfifo mktemp more mount mv neofetch '
  + 'nice nl nohup nproc numfmt od passwd paste perl pidof popd pr printenv printf pushd pwd read readlink realpath renice rev rm rmdir '
  + 'script sed select seq set sha1sum sha256sum sha512sum shift shopt shred shuf sleep sort source split stat stdbuf stty su sudo sum '
  + 'sync tac tail tar tee test time timeout touch tr trap true truncate tsort tty type ulimit umask umount unalias uname unexpand uniq '
  + 'unlink unset useradd userdel usermod wait wc whereis which who whoami xargs yes zcat zgrep').split(' ');

/** Not in the image, but `apt install` works there: these packages ship with the Lab. */
export const LAB_PACKAGES = ['git', 'jq', 'python3', 'ruby', 'openssl', 'tree', 'cowsay', 'lolcat', 'nano'];

const KNOWN = new Set(LAB_COMMANDS);
const SKIP = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{', '}', 'fi', 'done', 'esac', 'sudo', 'time']);

export interface RealLinuxOffer { command: string; reason: string }

export function realLinuxOffer(line: string, result: { stderr: string; code: number }): RealLinuxOffer | undefined {
  if (result.code === 130 || /Windows habit\?|can be installed with/.test(result.stderr)) return;
  const reason = limitReached(line, result.stderr);
  if (!reason) return;
  const words = commandWords(line);
  if (!words.length || !words.every(word => KNOWN.has(word) || LAB_PACKAGES.includes(word))) return;
  const install = [...new Set(words.filter(word => !KNOWN.has(word)))];
  return { reason, command: `${install.length ? `sudo apt install -y ${install.join(' ')} && ` : ''}${line.trim()}` };
}

const SYNTAX = 'The practice terminal can’t run this kind of shell syntax.';

function limitReached(line: string, stderr: string): string | undefined {
  const unquotedOnly = line.replace(/\\./g, '').replace(/'[^']*'/g, '');
  const bare = unquotedOnly.replace(/"[^"]*"/g, '');
  // The practice shell treats these as plain text, so the command can "succeed" with the wrong output.
  if (/\$\(|`/.test(unquotedOnly) || /(^|\s)\d>|&>|>&|<<|(^|[^&>])&(?![&>\d])|\{[^{}\s]*(?:,|\.\.)[^{}\s]*\}|\w\s*\(\)|(^|[;|]\s*)\(/.test(bare)) return SYNTAX;
  const missing = [...stderr.matchAll(/^(.+?): command not found$/gm)].map(match => match[1]!);
  if (missing.some(name => /^(for|if|while|until|case|\w+=.*)$/.test(name))) return SYNTAX;
  if (missing.length) return `The practice terminal doesn’t have ${missing[0]}.`;
  const option = /^(?:bash: )?([\w-]+): (?:-\S*: )?invalid option/m.exec(stderr) ?? /^([\w-]+): this teaching/im.exec(stderr);
  if (option) return `The practice version of ${option[1]} doesn’t have that option.`;
  const usage = /^Usage: ([\w-]+)/m.exec(stderr);
  if (usage && new RegExp(`(^|\\s)${usage[1]}\\s+\\S`).test(line)) return `The practice version of ${usage[1]} can’t do that.`;
}

/** The program each part of the line runs. Anything unclear, such as a script path, is returned as is and so not offered. */
function commandWords(line: string): string[] {
  const plain = line.replace(/\\./g, 'Q').replace(/'[^']*'|"[^"]*"/g, 'Q').replace(/\$\(\([^)]*\)\)/g, 'Q')
    .replace(/\w+\s*\(\)/g, '').replace(/\d?>>?\s*&\d|&>/g, ' >');
  const words: string[] = [];
  for (const part of plain.split(/[;|&()`\n]+/)) {
    for (const token of part.trim().split(/\s+/)) {
      if (!token || SKIP.has(token) || /^\w+=/.test(token)) continue;
      if (/^(for|case|select|in|Q|\$.*|\d.*|[<>].*)$/.test(token)) break;
      words.push(token);
      break;
    }
  }
  // `for i in …; do` and assignments alone need no program.
  return words.length || !/\b(for|case)\b|\w=/.test(plain) ? words : ['true'];
}
