/** Something Vasu can explain. To teach him a topic, add one of these to a file in topics/: nothing else changes. */
export interface Topic {
  id: string;
  /** Shown as a button when he offers this topic. */
  title: string;
  /** Ways people ask for it. These are what a question is compared with, so use their words, not ours. */
  ask: string[];
  /** The answer, in the chat's small Markdown: `code` and **bold**. Bold names of apps are checked by a test. */
  text: string;
  /** The app to offer opening. */
  app?: string;
  /** Topics to offer next. */
  related?: string[];
}

/** An error message and what to do about it. Recognised when it is pasted, on screen, or from the last command. */
export interface Problem {
  id: string;
  match: RegExp;
  /** The message as people see it. A test checks that `source` still contains it, so a reworded error is noticed. */
  example: string;
  /** Where TuxOS says it, or null for messages that come from real programs. */
  source: string | null;
  text: string;
  app?: string;
  related?: string[];
}
export interface GuideAnswer { text: string; app?: string; related?: { id: string; title: string }[] }
