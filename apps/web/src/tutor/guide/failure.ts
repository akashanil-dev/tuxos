import type { KernelEvent } from '@tuxos/sdk';

export interface GuideCommand {
  name: string;
  summary: string;
  usage?: string;
}

interface ShellRun {
  line: string;
  code: number;
  stderr?: string;
}

export function lastFailure(recent: KernelEvent[]): ShellRun | undefined {
  for (const event of [...recent].reverse()) {
    if (event.action.type !== 'shell.ran' || event.actor.kind !== 'user' || !event.ok) continue;
    const run = event.action.payload as ShellRun;
    return run.code === 0 ? undefined : run;
  }
  return undefined;
}

/** What a failed command’s error means, using the command’s own usage line. */
export function explainFailure(run: ShellRun, byName: Map<string, GuideCommand>): string {
  const program = run.line.trim().split(/\s+/).find((word) => word !== 'sudo') ?? '';
  const error = (run.stderr ?? '').trim().split('\n')[0] ?? '';
  const said = error ? ` It said: \`${error.slice(0, 160)}\`.` : '';
  const usage = byName.get(program)?.usage;
  const how = usage ? ` Its usage is \`${usage}\`.` : '';
  if (/command .*not found|command not found/i.test(error) || run.code === 127) {
    const suggestion = (run.stderr ?? '').split('\n').find(line => /^(Windows habit|Did you mean|sudo apt install)/.test(line));
    return `\`${run.line}\` could not find that command.${said} ${suggestion ? `The shell suggests: ${suggestion}. ` : ''}Read \`man COMMAND\`, check spelling with Tab, or type \`help\`. Suggestions are not run automatically.`;
  }
  if (/permission denied|operation not permitted/i.test(error)) {
    return `\`${run.line}\` was refused: your user isn't allowed to do that.${said} Run \`ls -l\` on the file to `
      + 'see its permissions and owner. For a file you own, `chmod` can change them; for system files, use `sudo` '
      + 'if you really need to.';
  }
  if (/no such file or directory/i.test(error)) {
    return `\`${run.line}\` couldn't find a file or directory.${said} Check where you are with \`pwd\`, look `
      + 'with `ls`, and use Tab to complete names so they are spelled exactly (Linux names are case-sensitive).';
  }
  if (/missing operand|requires an argument|usage:/i.test(error)) {
    return `\`${program}\` needs more to work with.${said}${how}`;
  }
  if (/invalid option|unrecognized option/i.test(error)) {
    return `\`${program}\` doesn't have that option.${said}${how}`;
  }
  return `\`${run.line}\` ended with an error (exit status ${run.code}).${said}${how} Read the message closely: it `
    + 'usually names the file or option that was the problem.';
}
