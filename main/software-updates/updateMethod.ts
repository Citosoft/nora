import path from "node:path";
import type { UpdatableProvider, UpdateMethod, UpdateMethodHost } from "@main/types/software-updates/service.types";

const command = (executable: string, args: readonly string[], binDirectory: string | null = null): UpdateMethod => ({ kind: "command", command: { executable, args, binDirectory } });

/** The global npm folder an executable was installed from; null when it came some other way. */
async function npmInstall({ npmPackage }: UpdatableProvider, executablePath: string, realPath: string, host: UpdateMethodHost): Promise<{ modules: string; prefix: string; bin: string } | null> {
  if (!npmPackage) return null;
  if (host.platform === "win32") {
    // npm's Windows shims sit beside `node_modules` and are not links into it.
    const prefix = path.win32.dirname(executablePath);
    const modules = path.win32.join(prefix, "node_modules");
    return await host.exists(path.win32.join(modules, ...npmPackage.split("/"))) ? { modules, prefix, bin: prefix } : null;
  }
  const end = realPath.indexOf(`/lib/node_modules/${npmPackage}/`);
  if (end < 0) return null;
  const prefix = realPath.slice(0, end) || "/";
  return { modules: path.posix.join(prefix, "lib", "node_modules"), prefix, bin: path.posix.join(prefix, "bin") };
}

/** Homebrew keeps each formula and cask under its own name. */
function homebrewUpdate(realPath: string): UpdateMethod | null {
  const match = /^(.*)\/(Cellar|Caskroom)\/([^/]+)\//.exec(realPath);
  if (!match) return null;
  const [, root, kind, name] = match;
  const bin = path.posix.join(root, "bin");
  return command(path.posix.join(bin, "brew"), ["upgrade", kind === "Caskroom" ? "--cask" : "--formula", name], bin);
}

/** Updates a provider the way it was installed, since another way would add a second copy that is never used. */
export async function resolveUpdateMethod(provider: UpdatableProvider, executablePath: string, host: UpdateMethodHost): Promise<UpdateMethod> {
  if (host.isManaged(executablePath)) return { kind: "with-nora" };
  const realPath = await host.realPath(executablePath).catch(() => executablePath);
  const homebrew = host.platform === "win32" ? null : homebrewUpdate(realPath);
  if (homebrew) return homebrew;
  const npm = await npmInstall(provider, executablePath, realPath, host);
  if (npm) {
    if (!await host.canWrite(npm.modules)) return { kind: "manual", reason: `It was installed for every user of that computer, in ${npm.modules}, which Nora may not change.` };
    const own = host.platform === "win32" ? path.win32.join(npm.bin, "npm.cmd") : path.posix.join(npm.bin, "npm");
    const executable = await host.exists(own) ? own : host.platform === "win32" ? "npm.cmd" : "npm";
    return command(executable, ["install", "--global", "--prefix", npm.prefix, `${provider.npmPackage}@latest`], npm.bin);
  }
  // `pipefail`, so a download that fails is not taken for an installer with nothing to do.
  if (provider.installer && host.platform !== "win32" && realPath.includes(provider.installer.folder)) return command("bash", ["-c", `set -o pipefail; ${provider.installer.script}`]);
  if (provider.selfUpdate) return command(executablePath, provider.selfUpdate);
  return { kind: "manual", reason: "Nora does not know how it was installed. Update it on that computer." };
}
