/**
 * Bundles the headless server so a machine installs no packages: one file per program it runs, at the paths the compiled
 * code expects. Only packages with compiled parts stay outside (see nativePackages.mjs).
 */
import { build } from "esbuild";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { bundledPackageLockKeys } from "../bundledPackages.mjs";
import { NATIVE_PACKAGES } from "./nativePackages.mjs";

/** Entries of the compiled code that run as their own process. */
const PROGRAMS = ["main/server/cli.js", "main/mcp-stdio-bridge/cli.js"];
/** Started by path through `require.resolve`, so it keeps its place in node_modules. */
const OUTLOOK = "node_modules/@softeria/ms-365-mcp-server";
const OUTLOOK_FILES = ["package.json", "LICENSE", "dist/endpoints.json"];
const LICENCE_FILE = /^(licen[cs]e|copying|notice)/i;

const shared = { bundle: true, platform: "node", target: "node24", logLevel: "warning", metafile: true };

/** Compiled modules find their files from `__dirname`, which bundling would change, so each keeps the folder it was compiled to. */
const keepFolders = (compiled) => ({
  name: "keep-folders",
  setup(context) {
    context.onLoad({ filter: /\.js$/ }, async ({ path: file }) => {
      const folder = path.relative(compiled, path.dirname(file)).split(path.sep).join("/");
      if (folder.startsWith("..")) return null;
      const contents = await readFile(file, "utf8");
      if (!/\b__dirname\b/.test(contents)) return null;
      const [, shebang, code] = /^(#!.*\n)?([\s\S]*)$/.exec(contents);
      return { contents: `${shebang ?? ""}const __dirname = require("node:path").join(__noraDist, ${JSON.stringify(folder)});${code}`, loader: "js" };
    });
  }
});

async function bundlePrograms(root, compiled, output) {
  const { metafile } = await build({
    ...shared, absWorkingDir: root, format: "cjs", outdir: `${output}/dist`, outbase: compiled, plugins: [keepFolders(compiled)],
    entryPoints: PROGRAMS.map((program) => `${compiled}/${program}`),
    external: [...NATIVE_PACKAGES, path.posix.relative("node_modules", OUTLOOK)],
    define: { "import.meta.url": "__noraModuleUrl" },
    banner: { js: 'const __noraDist = require("node:path").join(__dirname, "..", ".."), __noraModuleUrl = require("node:url").pathToFileURL(__filename).href;' }
  });
  return metafile;
}

async function bundleOutlook(root, output) {
  const { metafile } = await build({
    ...shared, absWorkingDir: root, format: "esm", entryPoints: [`${OUTLOOK}/dist/index.js`], outfile: `${output}/${OUTLOOK}/dist/index.js`,
    // Nora turns the system keychain off for it.
    external: ["keytar"],
    banner: { js: 'import { createRequire as __noraCreateRequire } from "node:module"; const require = __noraCreateRequire(import.meta.url);' }
  });
  for (const file of OUTLOOK_FILES) await cp(`${root}/${OUTLOOK}/${file}`, `${output}/${OUTLOOK}/${file}`);
  return metafile;
}

/** Licence texts of everything inlined, which no longer ships in folders of its own. */
async function licenceTexts(root, metafiles) {
  const packages = [...new Set(metafiles.flatMap(bundledPackageLockKeys))].sort();
  const sections = await Promise.all(packages.map(async (folder) => {
    const { name, version, license } = JSON.parse(await readFile(`${root}/${folder}/package.json`, "utf8"));
    const files = (await readdir(`${root}/${folder}`)).filter((file) => LICENCE_FILE.test(file));
    const texts = await Promise.all(files.map((file) => readFile(`${root}/${folder}/${file}`, "utf8")));
    return [`${name} ${version} (${license ?? "see below"})`, ...texts.map((text) => text.trim())].join("\n\n");
  }));
  return `Nora includes these packages.\n\n${sections.join(`\n\n${"-".repeat(80)}\n\n`)}\n`;
}

/** Writes the runnable server, without its native packages, into `output`. */
export async function bundleServer({ root, compiled, output }) {
  await mkdir(output, { recursive: true });
  const metafiles = [await bundlePrograms(root, compiled, output), await bundleOutlook(root, output)];
  await writeFile(`${output}/THIRD_PARTY_LICENSES.txt`, await licenceTexts(root, metafiles));
}
