import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { chmod, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { getStateDir } from "@main/noraPaths";
import { releases } from "./releases";

function usesMusl() {
  if (process.platform !== "linux" || !process.report) return false;
  const report = process.report.getReport();
  return "header" in report && !!report.header && typeof report.header === "object" && !("glibcVersionRuntime" in report.header);
}

const linuxMusl = usesMusl();

export function managedRelease(kind: keyof typeof releases, platform = process.platform, arch = process.arch) {
  const musl = platform === "linux" && kind === "claude" && linuxMusl;
  const target = `${platform}-${arch}${musl ? "-musl" : ""}`;
  const { version, integrity } = releases[kind];
  const checksum = integrity.get(target);
  if (!checksum) return null;
  const name = kind === "claude" ? `claude-agent-sdk-${target}` : "codex";
  const tag = kind === "claude" ? version : `${version}-${target}`;
  const scope = kind === "claude" ? "anthropic-ai" : "openai";
  const url = `https://registry.npmjs.org/@${scope}/${name}/-/${name}-${tag}.tgz`;
  const binary = platform === "win32" ? kind + ".exe" : kind;
  const triple = (arch === "arm64" ? "aarch64" : "x86_64") + (platform === "darwin" ? "-apple-darwin" : platform === "win32" ? "-pc-windows-msvc" : "-unknown-linux-musl");
  const executable = kind === "claude" ? binary : join("vendor", triple, "bin", binary);
  return { checksum, url, executable, directory: join(getStateDir(), "models", kind, version, target) };
}

export async function managedExecutable(kind: keyof typeof releases) {
  const release = managedRelease(kind);
  if (!release) return null;
  const path = join(release.directory, release.executable);
  return (await stat(path).catch(() => null))?.isFile() ? path : null;
}

export async function unpackVerified(archive: string, destination: string, checksum: string) {
  const hash = createHash("sha512");
  for await (const chunk of createReadStream(archive)) hash.update(chunk);
  if ("sha512-" + hash.digest("base64") !== checksum) throw new Error("Invalid provider checksum");
  const { extract } = await import("tar");
  await extract({ file: archive, cwd: destination, strict: true, strip: 1,
    filter: (_, entry) => "type" in entry && (entry.type === "File" || entry.type === "Directory") });
}

// A new Nora release can pin a newer runtime. Only upgrade providers previously installed by Nora.
export async function needsManagedUpdate(kind: keyof typeof releases): Promise<boolean> {
  const release = managedRelease(kind);
  if (!release || await managedExecutable(kind)) return false;
  const root = dirname(dirname(release.directory));
  const versions = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const version of versions) {
    if (!version.isDirectory() || !/^\d+\.\d+\.\d+$/.test(version.name)) continue;
    const path = join(root, version.name, basename(release.directory), release.executable);
    if ((await stat(path).catch(() => null))?.isFile()) return true;
  }
  return false;
}

const installing = new Map<string, Promise<void>>();

export function installManagedProvider(kind: keyof typeof releases): Promise<void> {
  const active = installing.get(kind);
  if (active) return active;
  const pending = download(kind).finally(() => installing.delete(kind));
  installing.set(kind, pending);
  return pending;
}

async function download(kind: keyof typeof releases) {
  const release = managedRelease(kind);
  if (!release) throw new Error("Unsupported platform");
  if (await managedExecutable(kind)) return;
  const parent = dirname(release.directory);
  await mkdir(parent, { recursive: true });
  const staging = await mkdtemp(join(parent, "download-"));
  try {
    const archive = join(staging, "provider.tgz");
    const destination = join(staging, "runtime");
    const response = await fetch(release.url, { redirect: "error", signal: AbortSignal.timeout(600_000) });
    if (!response.ok || !response.body) throw new Error("Provider download failed");
    const reader = response.body.getReader();
    await writeFile(archive, (async function* () {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) return;
        yield chunk.value;
      }
    })());
    await mkdir(destination);
    await unpackVerified(archive, destination, release.checksum);
    await chmod(join(destination, release.executable), 0o755);
    await rename(destination, release.directory);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
