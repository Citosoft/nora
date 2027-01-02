import type { SshConnection, SshResult } from "@/types/ssh.types";

/** A server whose password has to be changed first runs nothing else, and says so in place of the command. */
export const asksForNewPassword = ({ stdout, stderr }: SshResult): boolean => /password (?:has )?expired|password change required|(?:change|changing) your password/i.test(stdout + stderr);

const REFUSED = "The server did not accept this password.";

/**
 * Changes an expired password by answering the questions the server asks in a terminal. Resolves with why the server refused
 * the new one, or null once it is changed. After a refusal the server goes on asking until the connection is closed.
 */
export const changeExpiredPassword = (connection: SshConnection, current: string, next: string): Promise<string | null> => new Promise((resolve, reject) => {
  let answered = 0;
  let chosen = false;
  connection.converse("true", {
    onOutput(text, type) {
      const question = /([^\n]*password[^\n]*):\s*$/i.exec(text.slice(answered));
      if (!question) return;
      const said = text.slice(answered, answered + question.index).split("\n").map((line) => line.trim()).filter(Boolean);
      answered = text.length;
      const asks = question[1] ?? "";
      if (/retype|re-enter|again|confirm/i.test(asks)) return type(`${next}\n`);
      if (!/new/i.test(asks) && !chosen) return type(`${current}\n`);
      // Asked for a new one again, so the first was not good enough.
      if (chosen) return resolve(said.at(-1)?.replace(/^BAD PASSWORD: */i, "") ?? REFUSED);
      chosen = true;
      type(`${next}\n`);
    }
  }).then((exitCode) => resolve(exitCode === 0 ? null : REFUSED), reject);
});
