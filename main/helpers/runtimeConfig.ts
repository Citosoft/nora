import path from "node:path";

/**
 * The build writes its generated configuration to `<out>/runtime/` (`scripts/*-build-config.mjs` write `dist/runtime/`), and
 * main compiles to `<out>/main/`. This module compiles to `<out>/main/helpers/`, so every reader resolves the folder here rather
 * than counting `..` from wherever it happens to live.
 */
export const RUNTIME_CONFIG_DIRECTORY = path.resolve(__dirname, "..", "..", "runtime");

/** Where a generated runtime configuration file sits in this build. */
export function runtimeConfigPath(fileName: string): string {
  return path.join(RUNTIME_CONFIG_DIRECTORY, fileName);
}
