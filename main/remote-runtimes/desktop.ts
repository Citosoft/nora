import path from "node:path";
import { app } from "electron";
import { isDevServiceOverrideAllowed, resolveControlPlaneOrigin } from "@main/helpers/serviceEndpoints";
import { clerkIssuer } from "@main/account/config";
import { createRemoteControlPlane } from "@main/remote-access/controlPlane";
import type { DesktopRemoteRuntimesOptions, RemoteRuntimesService } from "@main/types/remote-runtimes/service.types";
import { plainComputerName } from "./computerName";
import { openRuntimeSocket } from "./runtimeSocket";
import { createServerLinker } from "./linkServer";
import { createServerAddresses } from "./server-setup/addresses";
import { createServerDescriber, createServerUnlinker } from "./server-setup/identity";
import { createServerInstaller } from "./server-setup/install";
import { readServerPackage } from "./server-setup/package";
import { createServerUninstaller } from "./server-setup/uninstall";
import { openSshCommand } from "./server-setup/sshCommand";
import { openSshLinkPipe } from "./sshLinkPipe";
import { createRemoteRuntimesService } from "./service";
import { createRuntimeConnector } from "./session";
import { scheduleTimer } from "@shared/remote-access/client/webSocketFactory";
import { createSessionTokens } from "./sessionToken";

/** Headers only carry plain characters; without a usable name the other computer works one out. */
const headerLabel = (name: string): string | null => /^[\x20-\x7e]+$/.test(name) ? plainComputerName(name) : null;

/** Desktop composition only: the service and its parts take no Electron dependencies. */
export function createDesktopRemoteRuntimes(options: DesktopRemoteRuntimesOptions): RemoteRuntimesService {
  const origin = resolveControlPlaneOrigin(process.env, isDevServiceOverrideAllowed(app.isPackaged));
  const control = createRemoteControlPlane({ origin, fetch, sessionToken: options.account.sessionToken });
  return createRemoteRuntimesService({
    session: options.account.session,
    control,
    version: app.getVersion(),
    servers: {
      link: createServerLinker({ control, open: openSshLinkPipe, issuer: () => clerkIssuer(options.account.config().publishableKey),
        role: () => options.role() ?? { id: "developer" } }),
      describe: createServerDescriber(openSshCommand),
      unlink: createServerUnlinker(openSshCommand),
      uninstall: createServerUninstaller(openSshCommand),
      install: createServerInstaller({ open: openSshCommand, readPackage: () => readServerPackage(app.getAppPath(), app.getVersion()) }),
      addresses: createServerAddresses(path.join(options.directory, "server-addresses.json"))
    },
    token: createSessionTokens(options.account.sessionToken, Date.now),
    connect: createRuntimeConnector({ fetch: (input, init) => fetch(input, init), clientLabel: headerLabel(options.name), openSocket: openRuntimeSocket }),
    openSocket: openRuntimeSocket,
    name: options.name,
    ownIds: options.ownIds,
    registeredName: options.registeredName,
    schedule: scheduleTimer,
    now: Date.now,
    onChanged: options.onChanged,
    onTerminal: options.onTerminal
  });
}
