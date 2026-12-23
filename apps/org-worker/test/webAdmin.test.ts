import { webAdminConfigSchema } from "@shared/org-server/webAdmin";
import { describe, expect, it } from "vitest";
import { ADA } from "./fakes/coreHarness";
import { createHttpHarness, SERVER_ORIGIN } from "./fakes/httpHarness";
import { parseOrgWorkerConfig } from "../src/config";

const get = (path: string) => new Request(`${SERVER_ORIGIN}${path}`);

describe("web admin", () => {
  it("serves the app for every page inside it and hashed files as they are", async () => {
    const { handle } = createHttpHarness();
    for (const path of ["/admin", "/admin/", "/admin/members"]) {
      const page = await handle(get(path));
      expect(await page.text()).toBe("file:/admin/index.html");
      expect(page.headers.get("Cache-Control")).toBe("no-cache");
    }
    const script = await handle(get("/admin/assets/app-abc123.js"));
    expect(await script.text()).toBe("file:/admin/assets/app-abc123.js");
    expect(script.headers.get("Cache-Control")).toContain("immutable");
  });

  it("does not answer a missing file or an unknown API path with the app", async () => {
    const { handle } = createHttpHarness();
    expect((await handle(get("/admin/assets/gone.js"))).status).toBe(404);
    expect((await handle(get("/administrator"))).status).toBe(404);
    expect((await handle(get("/v1/unknown"))).status).toBe(404);
  });

  it("limits scripts to this server, Clerk and the bot check, and refuses framing", async () => {
    const policy = (await createHttpHarness().handle(get("/admin"))).headers.get("Content-Security-Policy") ?? "";
    expect(policy).toContain("script-src 'self' https://clerk.example.com https://challenges.cloudflare.com https://*.protect.clerk.com;");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it("publishes only public settings", async () => {
    const response = await createHttpHarness().handle(get("/admin/config.json"));
    expect(webAdminConfigSchema.parse(await response.json()).serverName).toBe("Acme Nora");
  });

  it("lets its own pages call the API, but only while it is turned on", async () => {
    const call = async (webAdmin: boolean) => {
      const h = createHttpHarness({ webAdmin });
      return (await h.handle(new Request(`${SERVER_ORIGIN}/v1/orgs`, {
        headers: { Authorization: `Bearer ${await h.token(ADA)}`, Origin: SERVER_ORIGIN }
      }))).status;
    };
    expect(await call(true)).toBe(200);
    expect(await call(false)).toBe(403);
  });

  it("is not found when no Clerk key is configured", async () => {
    expect((await createHttpHarness({ webAdmin: false }).handle(get("/admin"))).status).toBe(404);
    expect(parseOrgWorkerConfig({ PUBLIC_ORIGIN: SERVER_ORIGIN })?.clerkPublishableKey).toBeNull();
    expect(parseOrgWorkerConfig({ PUBLIC_ORIGIN: SERVER_ORIGIN, CLERK_PUBLISHABLE_KEY: "pk_test_nonsense" })).toBeNull();
  });
});
