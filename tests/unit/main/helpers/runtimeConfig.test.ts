import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { OAUTH_BUILD_CONFIG_PATH, readOAuthConfigValue } from "@main/helpers/oauthBuildConfig";
import { RUNTIME_CONFIG_DIRECTORY } from "@main/helpers/runtimeConfig";

/** This test compiles to `<out>/tests/unit/main/helpers/`, mirroring how main compiles to `<out>/main/`. */
const OUT_ROOT = path.resolve(__dirname, "..", "..", "..", "..");
const BUILD_OUT_DIR = "dist";
/** Each generated runtime config and the script that writes it during the build. */
const GENERATED_CONFIGS = [
  { script: "scripts/generate-oauth-build-config.mjs", file: "oauth-build-config.json" },
  { script: "scripts/analytics-build-config.mjs", file: "analytics-config.json" },
  { script: "scripts/account-build-config.mjs", file: "account-config.json" }
];

test("runtime config resolves to the build output's runtime folder, where the build scripts write it", () => {
  assert.equal(RUNTIME_CONFIG_DIRECTORY, path.join(OUT_ROOT, "runtime"));
  assert.equal(OAUTH_BUILD_CONFIG_PATH, path.join(OUT_ROOT, "runtime", "oauth-build-config.json"));
  const outDir = (JSON.parse(readFileSync("tsconfig.json", "utf8")) as { compilerOptions: { outDir: string } }).compilerOptions.outDir;
  assert.equal(outDir, BUILD_OUT_DIR, "main compiles to the folder the build scripts write runtime config into");
  for (const { script, file } of GENERATED_CONFIGS) {
    assert.ok(readFileSync(script, "utf8").includes(`"${BUILD_OUT_DIR}/runtime/${file}"`), `${script} writes ${BUILD_OUT_DIR}/runtime/${file}`);
  }
});

test("the bundled OAuth configuration is read from the generated file before the environment", (t) => {
  mkdirSync(RUNTIME_CONFIG_DIRECTORY, { recursive: true });
  t.after(() => rmSync(RUNTIME_CONFIG_DIRECTORY, { recursive: true, force: true }));
  writeFileSync(OAUTH_BUILD_CONFIG_PATH, JSON.stringify({ NORA_GOOGLE_CLIENT_ID: "bundled-client-id" }));
  const previous = process.env.NORA_GOOGLE_CLIENT_ID;
  process.env.NORA_GOOGLE_CLIENT_ID = "environment-client-id";
  t.after(() => { if (previous === undefined) delete process.env.NORA_GOOGLE_CLIENT_ID; else process.env.NORA_GOOGLE_CLIENT_ID = previous; });
  assert.equal(readOAuthConfigValue("NORA_GOOGLE_CLIENT_ID"), "bundled-client-id");
});
