/** Error text the learner can see, so “why did it fail?” also works outside the practice Terminal. Read only when they
 * ask, and only passed to the offline guide in this browser. */
export function readScreen(): { focused: string; others: string } {
  const text = (scope: ParentNode) => [
    ...scope.querySelectorAll<HTMLElement>('[role="alert"]'),
    // xterm keeps its visible lines here for screen readers.
    ...scope.querySelectorAll<HTMLElement>('.linux-lab .xterm-accessibility-tree'),
  ].filter((element) => !element.closest('.tutor-panel')).map(lines).join('\n');
  const focused = document.querySelector('.app-window.focused');
  const others = [...document.querySelectorAll('.app-window:not(.focused)')].map(text);
  const outside = [...document.querySelectorAll<HTMLElement>('[role="alert"]')].filter((element) => !element.closest('.app-window, .tutor-panel')).map(lines);
  return { focused: focused ? text(focused) : '', others: [...others, ...outside].join('\n') };
}

function lines(element: HTMLElement): string {
  const rows = element.matches('.xterm-accessibility-tree') ? [...element.children] : [element];
  const shown = rows.map((row) => row.textContent?.trim() ?? '').filter(Boolean);
  // Only what follows the latest command counts: an older error may be solved already.
  const prompts = shown.flatMap((line, at) => /^\S+@\S+:.*[$#]( |$)/.test(line) ? [at] : []);
  const typed = prompts.filter((at) => /[$#]\s+\S/.test(shown[at]!)).at(-1);
  return shown.slice(typed ?? 0).join('\n');
}
