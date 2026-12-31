/**
 * The packages with compiled parts, which cannot be bundled: installed here for each processor a server may have, at the
 * versions in the app's lockfile, so the server itself needs neither npm nor a compiler.
 */
import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";

export const NATIVE_PACKAGES = ["node-pty", "sharp"];
/** All node-pty needs at run time; the rest is source and builds for other systems. */
const NODE_PTY_FILES = ["package.json", "LICENSE", "lib"];

/** Finds a package as Node would: the copy nested closest to the one that needs it. */
function resolveKey(packages, from, name) {
  for (let parent = from; ; parent = parent.slice(0, Math.max(0, parent.lastIndexOf("/node_modules/")))) {
    const key = `${parent ? `${parent}/` : ""}node_modules/${name}`;
    if (packages[key]) return key;
    if (!parent) return null;
  }
}

const runsOnServer = (name, entry) => !name.includes("musl") && (!entry.os || entry.os.includes("linux")) && !entry.cpu?.includes("wasm32");

/** Cuts the app's manifest and lockfile down to the named packages and what they need on a glibc Linux machine. */
export function trimManifests(manifest, lock, names) {
  const kept = {};
  const keep = (from, needed) => {
    for (const name of Object.keys(needed ?? {})) {
      const key = resolveKey(lock.packages, from, name);
      if (!key) throw new Error(`${name}, needed by ${from || "the server"}, is not in the lockfile.`);
      if (kept[key]) continue;
      const entry = { ...lock.packages[key] };
      kept[key] = entry;
      if (entry.optionalDependencies) {
        entry.optionalDependencies = Object.fromEntries(Object.entries(entry.optionalDependencies).filter(([child]) => {
          const childKey = resolveKey(lock.packages, key, child);
          return childKey && runsOnServer(child, lock.packages[childKey]);
        }));
      }
      keep(key, entry.dependencies);
      keep(key, entry.optionalDependencies);
    }
  };
  const dependencies = Object.fromEntries(names.map((name) => {
    const range = manifest.dependencies[name];
    if (!range) throw new Error(`The server needs ${name}, which is not in the app's dependencies.`);
    return [name, range];
  }));
  keep("", dependencies);
  return {
    manifest: { name: manifest.name, private: true, dependencies },
    lock: { name: manifest.name, lockfileVersion: lock.lockfileVersion, requires: true, packages: { "": { name: manifest.name, dependencies }, ...kept } }
  };
}

/** Installs them for one processor into `output`; `terminal` is node-pty's module compiled for it, which npm does not carry. */
export async function installNativePackages({ manifest, lock, arch, terminal, output, runNpm }) {
  const trimmed = trimManifests(manifest, lock, NATIVE_PACKAGES);
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/package.json`, JSON.stringify(trimmed.manifest));
  await writeFile(`${output}/package-lock.json`, JSON.stringify(trimmed.lock));
  runNpm(["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error", "--os=linux", `--cpu=${arch}`, "--libc=glibc"], output);
  for (const file of ["package.json", "package-lock.json", "node_modules/.package-lock.json"]) await rm(`${output}/${file}`);
  const nodePty = `${output}/node_modules/node-pty`;
  for (const entry of await readdir(nodePty)) if (!NODE_PTY_FILES.includes(entry)) await rm(`${nodePty}/${entry}`, { recursive: true });
  await cp(terminal, `${nodePty}/prebuilds/linux-${arch}/pty.node`);
}
