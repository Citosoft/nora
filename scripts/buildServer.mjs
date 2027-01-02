#!/usr/bin/env node
/**
 * Packs the headless server into `dist-server/nora-server-<version>.tar.gz`, ready to run apart from Node itself: the
 * bundled programs, the skills they serve, native packages per processor and an installer. The desktop app carries this
 * file and installs it over SSH; releases publish it too.
 *
 * node-pty publishes no Linux build. Release CI compiles one per processor into `server-natives/linux-<arch>/pty.node`,
 * and a processor without one is left out. NORA_REQUIRE_SERVER_NATIVES=1 makes both mandatory.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { bundleServer } from "./server/bundle.mjs";
import { installNativePackages } from "./server/nativePackages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
const compiled = `${root}/dist-server/compiled`;
const output = `${root}/dist-server/package`;

const run = (command, args, cwd = root) => {
  // COPYFILE_DISABLE stops macOS tar adding a `._` metadata file beside every packed file.
  const { status, error } = spawnSync(command, args, { cwd, stdio: "inherit", env: { ...process.env, COPYFILE_DISABLE: "1" } });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
};
// Programs run through Node itself: `npx` and `npm` are scripts Windows cannot start directly.
const runNpm = (args, cwd) => process.env.npm_execpath ? run(process.execPath, [process.env.npm_execpath, ...args], cwd) : run("npm", args, cwd);
const readJson = async (file) => JSON.parse(await readFile(`${root}/${file}`, "utf8"));

// A Windows checkout may have added carriage returns, which a Linux shell cannot run.
const readScript = async (name) => (await readFile(`${root}/scripts/server/${name}`, "utf8")).replaceAll("\r\n", "\n");

const terminalFor = (arch) => `${root}/server-natives/linux-${arch}/pty.node`;
const processors = ["x64", "arm64"].filter((arch) => existsSync(terminalFor(arch)));
const missing = ["x64", "arm64"].filter((arch) => !processors.includes(arch));
if (missing.length) {
  const message = `No terminal module for ${missing.join(" or ")} servers in server-natives/`;
  if (process.env.NORA_REQUIRE_SERVER_NATIVES === "1") { console.error(message); process.exit(1); }
  console.warn(`${message}, so this package will not install on them.`);
}

await rm(`${root}/dist-server`, { recursive: true, force: true });
run(process.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.server.json"]);
run(process.execPath, ["node_modules/tsc-alias/dist/bin/index.js", "-p", "tsconfig.server.json"]);
const manifest = await readJson("package.json");
// Shared code reads the app name and version from here, as in the desktop build.
await cp(`${root}/package.json`, `${compiled}/package.json`);

await bundleServer({ root, compiled, output });
const lock = await readJson("package-lock.json");
for (const arch of processors) await installNativePackages({ manifest, lock, arch, terminal: terminalFor(arch), output: `${output}/native/linux-${arch}`, runNpm });
await cp(`${root}/skills`, `${output}/dist/skills`, { recursive: true });
await writeFile(`${output}/package.json`, `${JSON.stringify({ name: manifest.name, version: manifest.version, private: true }, null, 2)}\n`);
for (const script of ["install.sh", "setup.sh"]) await writeFile(`${output}/${script}`, await readScript(script));

const archive = `dist-server/nora-server-${manifest.version}.tar.gz`;
run("tar", ["--no-xattrs", "-czf", archive, "-C", "dist-server/package", "."]);
// What a server needs to install itself from the release: which package is the latest and its checksum, in the form
// `sha256sum -c` reads, and the script that does it. Named apart from the package, which the desktop app carries.
const sha256 = createHash("sha256").update(await readFile(`${root}/${archive}`)).digest("hex");
await writeFile(`${root}/dist-server/nora-server.sha256`, `${sha256}  nora-server-${manifest.version}.tar.gz\n`);
await writeFile(`${root}/dist-server/setup-nora-server.sh`, await readScript("setup.sh"));
console.log(`Packed ${archive} for ${processors.join(" and ") || "no"} servers`);
