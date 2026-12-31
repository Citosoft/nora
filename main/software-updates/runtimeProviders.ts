import { personalizationErrorMessage } from "@main/personalization/errorMessage";
import { managedRelease } from "@main/providers/managed/runtime";
import type { InstallableProvider, RuntimeProviders, SoftwareUpdatesDeps } from "@main/types/software-updates/service.types";
import { isRuntimeProviderKind } from "@shared/providers/providerKinds";

/** Installs providers into the running runtime, and has it offer ones that were installed by hand since it started. */
export function connectRuntimeProviders(runtime: () => RuntimeProviders | null): Pick<SoftwareUpdatesDeps, "canInstall" | "install" | "onFound"> {
  /** Providers the runtime was already asked to look for, so one it cannot use is not looked for at every check. */
  let looked: ReadonlySet<string> = new Set();
  const isManaged = (id: string): id is InstallableProvider => id === "claude" || id === "codex";
  return {
    canInstall: (id) => isManaged(id) && managedRelease(id) !== null,
    async install(id) {
      const target = runtime();
      if (!target || !isManaged(id)) throw new Error("Nora cannot install this provider here.");
      try { await target.request({ kind: "install-provider", provider: id }); }
      catch (error) { throw new Error(personalizationErrorMessage(error, "install-provider"), { cause: error }); }
    },
    async onFound(ids) {
      const target = runtime();
      if (!target) return;
      const offered = new Set<string>(target.state().providers.map(({ kind }) => kind));
      const missing = ids.filter((id) => isRuntimeProviderKind(id) && !offered.has(id));
      const isNew = missing.some((id) => !looked.has(id));
      looked = new Set(missing);
      if (isNew) await target.request({ kind: "refresh-providers" });
    }
  };
}
