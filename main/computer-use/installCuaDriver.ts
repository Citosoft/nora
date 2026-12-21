import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ComputerUseInstallProgress } from "@shared/types/computer-use/computerUse.types";
import { getManagedCuaDriverDir } from "./resolveCuaBinary";

const execFileAsync = promisify(execFile);
const RELEASES_API_URL = "https://api.github.com/repos/trycua/cua/releases?per_page=30";
const PROGRESS_THROTTLE_MS = 120;

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface GitHubReleaseEntry {
  tag_name: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: readonly GitHubReleaseAsset[];
}

export interface InstallCuaDriverOptions {
  installDir?: string;
  platform?: NodeJS.Platform;
  arch?: string;
  onProgress?: (progress: ComputerUseInstallProgress) => void;
  fetchImpl?: typeof fetch;
}

export interface InstallCuaDriverResult {
  binaryPath: string;
  version: string;
}

const IGNORED_ASSET_SUFFIXES = [".sha256", ".sha256sum", ".sig", ".pem", ".asc", ".bundle", ".sbom", ".json", ".txt", ".whl", ".sh", ".ps1"];
const IGNORED_CHECKSUM_SUFFIXES = [".json", ".sig", ".pem", ".asc", ".bundle"];

function isArchiveOrBinaryAsset(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower.includes("sha256") || lower.includes("checksum")) return false;
  // Exclude npm native addon tarballs (`trycua-cua-driver-<os>-<arch>-<ver>.tgz`) and skills bundles,
  // which do not contain the standalone `cua-driver` CLI executable.
  if (lower.startsWith("trycua-") || lower.includes("-skills.") || lower.endsWith("-skills.tar.gz")) return false;
  return !IGNORED_ASSET_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function assetVariantRank(name: string): number {
  const lower = name.toLowerCase();
  if (lower.includes("-cli.")) return 0;
  if (lower.includes("-binary.")) return 1;
  return 2;
}

function targetMatchersFor(platform: NodeJS.Platform, arch: string): readonly string[] {
  if (platform === "darwin") {
    return arch === "arm64"
      ? ["aarch64-apple-darwin", "darwin-arm64", "darwin-aarch64", "macos-arm64", "macos-aarch64", "universal-apple-darwin", "darwin-universal", "macos-universal"]
      : ["x86_64-apple-darwin", "darwin-x86_64", "darwin-x64", "darwin-amd64", "macos-x86_64", "macos-x64", "universal-apple-darwin", "darwin-universal", "macos-universal"];
  }
  if (platform === "win32") {
    return arch === "arm64"
      ? ["aarch64-pc-windows", "windows-arm64", "windows-aarch64", "win32-arm64", "win-arm64"]
      : ["x86_64-pc-windows", "windows-x86_64", "windows-x64", "windows-amd64", "win32-x64", "win-x64"];
  }
  return arch === "arm64"
    ? ["aarch64-unknown-linux", "linux-arm64", "linux-aarch64"]
    : ["x86_64-unknown-linux", "linux-x86_64", "linux-x64", "linux-amd64"];
}

/** Selects the best matching `cua-driver` release asset for the given OS and CPU architecture. */
export function selectCuaDriverAsset(
  assets: readonly GitHubReleaseAsset[],
  platform: NodeJS.Platform,
  arch: string
): GitHubReleaseAsset | null {
  const candidates = assets.filter((asset) => {
    const lower = asset.name.toLowerCase();
    return lower.includes("cua-driver") && isArchiveOrBinaryAsset(asset.name);
  });
  const matchers = targetMatchersFor(platform, arch);
  for (const matcher of matchers) {
    const matching = candidates.filter((asset) => asset.name.toLowerCase().includes(matcher));
    if (matching.length > 0) {
      matching.sort((a, b) => assetVariantRank(a.name) - assetVariantRank(b.name));
      return matching[0] ?? null;
    }
  }
  return null;
}

/** Selects the SHA-256 checksum manifest asset (e.g. `SHA256SUMS`) for a release, ignoring sigstore/signature files. */
export function selectChecksumsAsset(
  assets: readonly GitHubReleaseAsset[],
  assetName: string
): GitHubReleaseAsset | null {
  const usable = assets.filter((entry) => {
    const lower = entry.name.toLowerCase();
    return !IGNORED_CHECKSUM_SUFFIXES.some((suffix) => lower.endsWith(suffix));
  });
  const sha256Sums = usable.find((entry) => entry.name.toLowerCase() === "sha256sums");
  if (sha256Sums) return sha256Sums;
  const checksumsTxt = usable.find((entry) => entry.name.toLowerCase() === "checksums.txt");
  if (checksumsTxt) return checksumsTxt;
  const lowerAsset = assetName.toLowerCase();
  return usable.find((entry) => {
    const lower = entry.name.toLowerCase();
    return lower === `${lowerAsset}.sha256` || lower === `${lowerAsset}.sha256sum`;
  }) ?? null;
}

/** Parses a standard `SHA256SUMS` file and returns the expected lowercase hex digest for `assetName`, if present. */
export function parseSha256ForAsset(checksumsText: string, assetName: string): string | null {
  for (const rawLine of checksumsText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (!match) continue;
    const [, hash, file] = match;
    if (path.basename(file.trim()) === assetName) {
      return hash.toLowerCase();
    }
  }
  return null;
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function downloadFileWithProgress(
  url: string,
  destinationPath: string,
  fetchImpl: typeof fetch,
  onChunk: (bytesReceived: number, totalBytes: number | undefined) => void
): Promise<void> {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": "Nora-Desktop" },
    redirect: "follow"
  });
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download cua-driver (${response.status} ${response.statusText}).`);
  }
  const contentLengthHeader = response.headers.get("content-length");
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : undefined;
  const validTotal = totalBytes && Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : undefined;

  const fileStream = fs.createWriteStream(destinationPath);
  const reader = response.body.getReader();
  let bytesReceived = 0;
  let lastEmit = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        bytesReceived += value.byteLength;
        if (!fileStream.write(value)) {
          await new Promise<void>((resolve) => fileStream.once("drain", resolve));
        }
        const now = Date.now();
        if (now - lastEmit >= PROGRESS_THROTTLE_MS) {
          lastEmit = now;
          onChunk(bytesReceived, validTotal);
        }
      }
    }
    onChunk(bytesReceived, validTotal);
  } finally {
    await new Promise<void>((resolve, reject) => {
      fileStream.end((err?: Error | null) => (err ? reject(err) : resolve()));
    });
  }
}

async function extractArchive(archivePath: string, extractDir: string, platform: NodeJS.Platform): Promise<void> {
  const lower = archivePath.toLowerCase();
  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
    await execFileAsync("tar", ["-xzf", archivePath, "-C", extractDir]);
    return;
  }
  if (lower.endsWith(".zip")) {
    if (platform === "win32") {
      await execFileAsync("powershell", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`
      ]);
      return;
    }
    if (platform === "darwin") {
      await execFileAsync("ditto", ["-xk", archivePath, extractDir]);
      return;
    }
    await execFileAsync("unzip", ["-o", archivePath, "-d", extractDir]);
    return;
  }
  const targetName = platform === "win32" ? "cua-driver.exe" : "cua-driver";
  await fsPromises.copyFile(archivePath, path.join(extractDir, targetName));
}

async function findBinaryRecursive(dir: string, targetName: string, caseInsensitive: boolean): Promise<string | null> {
  const entries = await fsPromises.readdir(dir, { withFileTypes: true });
  const expectedLower = targetName.toLowerCase();
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const matches = caseInsensitive ? entry.name.toLowerCase() === expectedLower : entry.name === targetName;
    if (entry.isFile() && matches) {
      return full;
    }
    if (entry.isDirectory()) {
      const nested = await findBinaryRecursive(full, targetName, caseInsensitive);
      if (nested) return nested;
    }
  }
  return null;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Downloads, verifies (SHA-256 when published), and installs the latest `cua-driver` binary for the current OS/arch
 * into Nora's managed tools directory (`~/.nora/tools/cua-driver/`).
 */
export async function installCuaDriver(options: InstallCuaDriverOptions = {}): Promise<InstallCuaDriverResult> {
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const installDir = options.installDir ?? getManagedCuaDriverDir();
  const fetchImpl = options.fetchImpl ?? fetch;
  const emit = (progress: ComputerUseInstallProgress): void => { options.onProgress?.(progress); };
  const binName = platform === "win32" ? "cua-driver.exe" : "cua-driver";

  emit({ phase: "checking", message: "Checking latest cua-driver release on GitHub…" });

  const releaseRes = await fetchImpl(RELEASES_API_URL, {
    headers: {
      "User-Agent": "Nora-Desktop",
      Accept: "application/vnd.github+json"
    }
  });
  if (!releaseRes.ok) {
    throw new Error(`Could not query cua-driver releases (${releaseRes.status} ${releaseRes.statusText}).`);
  }

  const releases = (await releaseRes.json()) as GitHubReleaseEntry[];
  const matchingRelease = releases.find((release) =>
    !release.draft &&
    release.tag_name.startsWith("cua-driver-rs-v") &&
    selectCuaDriverAsset(release.assets ?? [], platform, arch) !== null
  ) ?? releases.find((release) =>
    !release.draft &&
    selectCuaDriverAsset(release.assets ?? [], platform, arch) !== null
  );

  if (!matchingRelease) {
    throw new Error(`No prebuilt cua-driver binary was found for ${platform}/${arch} on trycua/cua releases.`);
  }

  const asset = selectCuaDriverAsset(matchingRelease.assets ?? [], platform, arch);
  if (!asset) {
    throw new Error(`No matching cua-driver asset found for ${platform}/${arch} in ${matchingRelease.tag_name}.`);
  }

  const version = matchingRelease.tag_name.replace(/^cua-driver-rs-/, "");
  const tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "nora-cua-install-"));

  try {
    const archivePath = path.join(tempRoot, asset.name);
    emit({ phase: "downloading", version, bytesReceived: 0, totalBytes: asset.size, percent: 0, message: `Downloading ${asset.name}…` });

    await downloadFileWithProgress(asset.browser_download_url, archivePath, fetchImpl, (bytesReceived, totalBytes) => {
      const effectiveTotal = totalBytes ?? asset.size;
      const percent = effectiveTotal && effectiveTotal > 0 ? Math.min(99, Math.round((bytesReceived / effectiveTotal) * 100)) : undefined;
      const sizeLabel = effectiveTotal ? `${formatMb(bytesReceived)} / ${formatMb(effectiveTotal)}` : formatMb(bytesReceived);
      emit({
        phase: "downloading",
        version,
        bytesReceived,
        ...(effectiveTotal ? { totalBytes: effectiveTotal } : {}),
        ...(percent !== undefined ? { percent } : {}),
        message: `Downloading ${asset.name} (${sizeLabel})…`
      });
    });

    const checksumsAsset = selectChecksumsAsset(matchingRelease.assets ?? [], asset.name);
    if (checksumsAsset) {
      emit({ phase: "verifying", version, percent: 99, message: "Verifying SHA-256 checksum…" });
      const checksumRes = await fetchImpl(checksumsAsset.browser_download_url, {
        headers: { "User-Agent": "Nora-Desktop" },
        redirect: "follow"
      });
      if (checksumRes.ok) {
        const expected = parseSha256ForAsset(await checksumRes.text(), asset.name);
        if (expected) {
          const actual = await computeFileSha256(archivePath);
          if (actual !== expected) {
            throw new Error(`Checksum mismatch for ${asset.name}. Download aborted for safety.`);
          }
        }
      }
    }

    const extractDir = path.join(tempRoot, "extracted");
    await fsPromises.mkdir(extractDir, { recursive: true });
    emit({ phase: "extracting", version, percent: 99, message: "Extracting cua-driver…" });
    await extractArchive(archivePath, extractDir, platform);

    const extractedBinary = await findBinaryRecursive(extractDir, binName, platform === "win32");
    if (!extractedBinary) {
      throw new Error(`Downloaded archive (${asset.name}) did not contain ${binName}.`);
    }

    await fsPromises.mkdir(installDir, { recursive: true });
    const destinationPath = path.join(installDir, binName);
    const stagingPath = `${destinationPath}.tmp`;
    await fsPromises.copyFile(extractedBinary, stagingPath);
    if (platform !== "win32") {
      await fsPromises.chmod(stagingPath, 0o755);
    }
    await fsPromises.rename(stagingPath, destinationPath);

    if (platform === "darwin") {
      await execFileAsync("xattr", ["-d", "com.apple.quarantine", destinationPath]).catch(() => undefined);
      // Some universal release binaries fail Apple Silicon AMFI verification until ad-hoc re-signed.
      const sigValid = await execFileAsync("codesign", ["--verify", destinationPath]).then(() => true, () => false);
      if (!sigValid) {
        await execFileAsync("codesign", ["--force", "--sign", "-", destinationPath]);
      }
    }

    emit({ phase: "complete", version, percent: 100, message: `Installed cua-driver ${version}.` });
    return { binaryPath: destinationPath, version };
  } finally {
    await fsPromises.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}
