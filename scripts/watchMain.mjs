import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { prepareSingleFileReplaceTscAliasPaths } from "tsc-alias";

// tsc-alias resolves imports by checking for emitted siblings. Give each watcher
// its own complete output tree so Electron never reads an intermediate rewrite.
const staging = fs.mkdtempSync(path.join(os.tmpdir(), "nora-watch-"));
process.on("exit", () => fs.rmSync(staging, { recursive: true, force: true }));
process.on("disconnect", () => process.exit());
process.on("SIGTERM", () => process.exit());
process.on("SIGINT", () => process.exit());

const aliasOptions = { outDir: staging };
const emitted = new Map();
const system = {
  ...ts.sys,
  writeFile(file, contents, ...args) {
    ts.sys.writeFile(file, contents, ...args);
    const relative = path.relative(staging, file);
    if (/^(main|shared)[/\\]/.test(relative)) emitted.set(relative, contents);
  }
};
const host = ts.createWatchCompilerHost("tsconfig.json", { ...aliasOptions, preserveWatchOutput: true }, system);
const rewrite = await prepareSingleFileReplaceTscAliasPaths(aliasOptions);
const compile = host.afterProgramCreate;
host.afterProgramCreate = (program) => {
  compile(program);
  const changed = emitted.size > 0;
  for (const [relative, fileContents] of emitted) {
    const output = path.resolve("dist", relative);
    const contents = rewrite({ fileContents, filePath: path.join(staging, relative) });
    if (ts.sys.readFile(output) === contents) continue;
    const temp = output + "." + process.pid + ".tmp";
    ts.sys.writeFile(temp, contents);
    fs.renameSync(temp, output);
  }
  emitted.clear();
  if (!process.send) return;
  // Compilation is synchronous. The parent can close the pipe before Node
  // delivers "disconnect", even while process.connected still reads true.
  if (!process.connected) process.exit(0);
  process.send({ changed }, (error) => {
    if (!error) return;
    if (error.code === "EPIPE" || error.code === "ERR_IPC_CHANNEL_CLOSED" || error.code === "ECONNRESET") {
      process.exit(0);
    }
    throw error;
  });
};
ts.createWatchProgram(host);
