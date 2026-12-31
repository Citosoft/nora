import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";

interface LockEntry {
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  os?: string[];
}
interface Manifest { name: string; dependencies: Record<string, string> }
interface Lock { lockfileVersion: number; packages: Record<string, LockEntry> }
interface NativePackages {
  trimManifests(manifest: Manifest, lock: Lock, names: readonly string[]): { manifest: Manifest; lock: Lock };
}

const load = (): Promise<NativePackages> => import(resolve("scripts/server/nativePackages.mjs"));

const manifest: Manifest = { name: "nora", dependencies: { image: "^1.0.0", window: "^1.0.0" } };
const lock: Lock = {
  lockfileVersion: 3,
  packages: {
    "": {},
    "node_modules/image": { version: "1.0.0", dependencies: { shared: "^2.0.0" }, optionalDependencies: { "image-linux": "1", "image-linuxmusl": "1", "image-darwin": "1" } },
    "node_modules/image/node_modules/shared": { version: "2.0.0" },
    "node_modules/shared": { version: "1.0.0" },
    "node_modules/image-linux": { os: ["linux"] },
    "node_modules/image-linuxmusl": { os: ["linux"] },
    "node_modules/image-darwin": { os: ["darwin"] },
    "node_modules/window": { dependencies: { shared: "^1.0.0" } }
  }
};

test("a server carries only the native packages it runs, built for Linux, at the app's versions", async () => {
  const { trimManifests } = await load();
  const server = trimManifests(manifest, lock, ["image"]);
  assert.deepEqual(server.manifest.dependencies, { image: "^1.0.0" });
  assert.deepEqual(Object.keys(server.lock.packages).sort(), ["", "node_modules/image", "node_modules/image-linux", "node_modules/image/node_modules/shared"]);
  assert.deepEqual(server.lock.packages["node_modules/image"].optionalDependencies, { "image-linux": "1" });
});

test("a package the app does not declare stops the build", async () => {
  const { trimManifests } = await load();
  assert.throws(() => trimManifests(manifest, lock, ["missing"]), /server needs missing/);
});
