import type { ActiveRemoteMount } from "@shared/appTypes";

export const formatRemoteMountTarget = (mount: ActiveRemoteMount): string =>
  `${mount.user ? `${mount.user}@` : ""}${mount.host || mount.remote}`;
