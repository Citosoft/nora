/**
 * Adds every organisation already stored on a deployed server to its directory, without marking any as used. Safe to
 * run again: organisations already listed are left alone.
 *
 *   node directory/catchUp.mjs <dev|cloud> [--list]     --list only counts what is stored
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";

const SERVERS = { dev: "nora-org-api-dev", cloud: "nora-org-api" };
const BATCH = 20;
const [environment, flag] = process.argv.slice(2);
const script = Object.hasOwn(SERVERS, environment ?? "") ? SERVERS[environment] : null;
if (script === null || (flag !== undefined && flag !== "--list")) {
  console.error("Usage: node directory/catchUp.mjs <dev|cloud> [--list]");
  process.exit(1);
}

const wrangler = (...args) => execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const token = wrangler("auth", "token").trim().split("\n").at(-1);

async function cloudflare(path) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json();
  if (!body.success) throw new Error(`Cloudflare refused ${path.split("?")[0]}: ${body.errors.map((error) => error.message).join("; ")}`);
  return body;
}

async function accountId() {
  const { result } = await cloudflare("/accounts?per_page=50");
  const chosen = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (chosen) return chosen;
  if (result.length !== 1) throw new Error("Set CLOUDFLARE_ACCOUNT_ID: this login reaches more than one account.");
  return result[0].id;
}

async function storedObjects() {
  const base = `/accounts/${await accountId()}/workers/durable_objects/namespaces`;
  const { result: namespaces } = await cloudflare(`${base}?per_page=1000`);
  const namespace = namespaces.find((entry) => entry.script === script && entry.class === "OrgHub");
  if (namespace === undefined) throw new Error(`${script} has no OrgHub storage.`);
  const ids = [];
  for (let cursor = ""; ;) {
    const page = await cloudflare(`${base}/${namespace.id}/objects?limit=1000${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
    ids.push(...page.result.filter((object) => object.hasStoredData).map((object) => object.id));
    cursor = page.result_info?.cursor ?? "";
    if (cursor === "" || page.result.length === 0) return ids;
  }
}

const ids = await storedObjects();
console.log(`${script}: ${ids.length} stored`);
if (flag === undefined) {
  const { env, dispose } = await getPlatformProxy({ configPath: fileURLToPath(new URL("catch-up.wrangler.jsonc", import.meta.url)), environment, persist: false });
  try {
    const totals = { added: 0, listed: 0, deleted: 0, failed: 0 };
    for (let start = 0; start < ids.length; start += BATCH) {
      for (const result of await env.CATCH_UP.addOrganisations(ids.slice(start, start + BATCH))) totals[result] += 1;
    }
    console.log(`Added ${totals.added}, already listed ${totals.listed}, deleted ${totals.deleted}, failed ${totals.failed}`);
    if (totals.failed > 0) process.exitCode = 1;
  } finally {
    await dispose();
  }
}
