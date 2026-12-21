import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { z } from "zod";

const origins = ["nora-account://renderer", "nora-account-dev://renderer"];
const redirectUrls = origins.map((origin) => `${origin}/`);
const instanceSchema = z.object({ id: z.string(), environment_type: z.string(), allowed_origins: z.array(z.string()).nullable() });
const redirectUrlSchema = z.object({ url: z.string() });
const redirectUrlListSchema = z.union([
  z.array(redirectUrlSchema),
  z.object({ data: z.array(redirectUrlSchema) }).transform((page) => page.data)
]);
const expectedInstance = process.argv[2];
if (!expectedInstance?.startsWith("ins_")) throw new Error("Usage: node scripts/configure-clerk.mjs <Clerk instance ID>");
if (!process.stdin.isTTY) throw new Error("Run this setup interactively in your terminal.");

// Suppress readline's terminal echo. The key is kept only in this process's memory.
const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
const prompt = createInterface({ input: process.stdin, output: muted, terminal: true });
let key;
try {
  process.stdout.write("Paste the Clerk secret key for this instance (hidden; never saved): ");
  key = (await prompt.question("")).trim();
  process.stdout.write("\n");
} finally { prompt.close(); }
if (!/^sk_(test|live)_/.test(key)) throw new Error("Expected a Clerk secret key.");

async function request(path, method, body) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`Clerk setup failed on ${method} ${path} (HTTP ${response.status}). Check the instance and key permissions.`);
  return response;
}
try {
  const instance = instanceSchema.parse(await (await request("/instance", "GET")).json());
  if (instance.id !== expectedInstance) throw new Error("This key belongs to a different Clerk instance. No settings were changed.");
  const nextOrigins = [...new Set([...(instance.allowed_origins ?? []), ...origins])];
  if (origins.some((origin) => !instance.allowed_origins?.includes(origin))) {
    await request("/instance", "PATCH", { allowed_origins: nextOrigins });
  }
  const verified = instanceSchema.parse(await (await request("/instance", "GET")).json());
  for (const origin of origins) {
    if (!verified.allowed_origins?.includes(origin)) throw new Error(`Clerk did not save desktop origin ${origin}.`);
  }
  const existingRedirects = redirectUrlListSchema.parse(await (await request("/redirect_urls?paginated=true&limit=500", "GET")).json());
  const existingRedirectSet = new Set(existingRedirects.map((entry) => entry.url));
  for (const url of redirectUrls) {
    if (!existingRedirectSet.has(url)) await request("/redirect_urls", "POST", { url });
  }
  const verifiedRedirects = new Set(redirectUrlListSchema.parse(await (await request("/redirect_urls?paginated=true&limit=500", "GET")).json()).map((entry) => entry.url));
  for (const url of redirectUrls) {
    if (!verifiedRedirects.has(url)) throw new Error(`Clerk did not save redirect URL ${url}.`);
  }
  console.log(`Nora desktop origins (${origins.join(", ")}) and native redirect URLs (${redirectUrls.join(", ")}) are enabled for this ${verified.environment_type} instance. Existing entries were preserved.`);
} finally { key = undefined; }
