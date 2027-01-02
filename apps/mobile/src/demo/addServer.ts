import type { AddServer, AddServerDeps } from "@/types/addServer.types";
import type { DirectoryClient } from "@/types/directoryClient.types";
import type { SshClient } from "@/types/ssh.types";
import type { ServerSetupState } from "@shared/types/remote-access/serverSetup.types";
import { createAddServer } from "@/server-setup/addServer";
import { SshFailure } from "@/server-setup/sshFailure";
import { DEFAULT_CONTROL_PLANE_URL } from "@shared/remote-access/constants";
import { PUBLIC_SERVER_RELEASES_URL } from "@shared/updateRepository";
import { demoRuntimeId } from "./seed";

const SETUP_ID = "demo-setup-0000000000x";
const FINGERPRINT = "SHA256:DemoServerFingerprintNotARealOne0000000000000";
const PROGRESS: readonly ServerSetupState[] = [{ status: "installing", step: "downloading" }, { status: "installing", step: "installing" },
  { status: "installing", step: "starting" }, { status: "linking" }, { status: "linked", installationId: demoRuntimeId, name: "Demo server" }];

/** Answers every command without connecting anywhere. */
const demoSsh: SshClient = {
  async open({ trustFingerprint }) {
    if (!trustFingerprint(FINGERPRINT)) throw new SshFailure("rejected-fingerprint");
    return { run: async () => ({ stdout: "", stderr: "", exitCode: 0 }), converse: async () => 0, close: () => undefined };
  }
};

/** Acts out adding a server with the app's real steps. It ends at the simulated computer, and nothing leaves the device. */
export function createDemoAddServer(connects: boolean, wait: AddServerDeps["wait"]): { addServer: AddServer; directory: Pick<DirectoryClient, "startServerSetup" | "readServerSetup" | "cancelServerSetup"> } {
  let progress: readonly ServerSetupState[] = [];
  const directory = {
    startServerSetup: async () => { progress = PROGRESS; return { setupId: SETUP_ID, code: `${SETUP_ID}.demo-code-that-works-nowhere`, expiresAt: new Date().toISOString() }; },
    readServerSetup: async (): Promise<ServerSetupState> => {
      const [next, ...rest] = progress;
      if (rest.length) progress = rest;
      return next ?? { status: "expired" };
    },
    cancelServerSetup: async (): Promise<ServerSetupState> => ({ status: "cancelled" })
  };
  return { directory, addServer: createAddServer({ ssh: connects ? demoSsh : null, directory: { ...directory, list: async () => [] }, userId: "nora-demo",
    serviceUrl: DEFAULT_CONTROL_PLANE_URL, releasesUrl: PUBLIC_SERVER_RELEASES_URL, wait }) };
}
