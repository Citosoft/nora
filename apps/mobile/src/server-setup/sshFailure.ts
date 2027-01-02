import type { SshProblem } from "@/types/ssh.types";

/** Why a connection failed, in our own terms rather than the SSH library's. */
export class SshFailure extends Error {
  constructor(readonly problem: SshProblem, options?: ErrorOptions) {
    super(`SSH connection failed: ${problem}`, options);
    this.name = "SshFailure";
  }
}
