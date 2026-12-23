import { describe, expect, it } from 'vitest';
import { realLinuxOffer } from './real-linux';

const missing = (...names: string[]) => ({ code: 127, stderr: names.map(name => `${name}: command not found\n`).join('') });
const ok = { code: 0, stderr: '' };

describe('realLinuxOffer', () => {
  it.each([
    ['sed s/a/b/ notes.txt', missing('sed')],
    ['sudo sed -i s/a/b/ x', missing('sed')],
    ['ls -lS', { code: 2, stderr: "ls: invalid option -- 'S'\nTry 'ls --help' for more information.\n" }],
    ['cd -P /', { code: 1, stderr: 'bash: cd: -P: invalid option\n' }],
    ['date +%s', { code: 1, stderr: 'Usage: date\n' }],
    ['tr -d a', { code: 1, stderr: 'tr: this teaching implementation supports tr SET1 SET2.\n' }],
    ['for i in 1 2; do echo $i; done', missing('for', 'do', 'done')],
    ['x=5; echo $x', missing('x=5')],
    ['echo $(date)', ok],
    ['echo "today: $(date)"', ok],
    ['ls 2>/dev/null', ok],
    ['echo hi 2>&1', ok],
    ['sleep 5 &', ok],
    ['echo {a,b}', ok],
    ['hi() { ls; }', missing('hi()', '}')],
  ])('offers the same line for %s', (line, result) => {
    expect(realLinuxOffer(line, result)).toMatchObject({ command: line });
  });

  it('installs a package first when the real machine needs it', () => {
    expect(realLinuxOffer('python3 -V', missing('python3'))?.command).toBe('sudo apt install -y python3 && python3 -V');
  });

  it.each([
    ['ls', ok],
    ['echo "a & b" \'$(x)\' && ls', ok],
    ['cat missing.txt', { code: 1, stderr: 'cat: missing.txt: No such file or directory\n' }],
    // The real machine cannot run these either.
    ['curl example.com', missing('curl')],
    ['ps aux', missing('ps')],
    ['echo $(curl example.com)', ok],
    ['gti status', missing('gti')],
    ['./script.sh', missing('./script.sh')],
    // The practice terminal has a better answer of its own.
    ['jq .', { code: 127, stderr: "Command 'jq' not found, but can be installed with:\nsudo apt install jq\n" }],
    ['dir', { code: 127, stderr: 'dir: command not found\nWindows habit? On Linux, try ls.\n' }],
    ['sleep 9 &', { code: 130, stderr: '' }],
    ['date', { code: 1, stderr: 'Usage: date\n' }],
  ])('stays quiet for %s', (line, result) => {
    expect(realLinuxOffer(line, result)).toBeUndefined();
  });
});
