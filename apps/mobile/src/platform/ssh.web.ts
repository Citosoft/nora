import type { SshClient } from "@/types/ssh.types";

/** Browsers cannot open SSH connections, so the web app shows a command to run instead. */
export const ssh: SshClient | null = null;
