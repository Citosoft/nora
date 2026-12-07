import assert from "node:assert/strict";
import test from "node:test";
import { createExternalSecretResolver } from "@main/secrets/externalResolver";
import { isOnePasswordReference, parseExternalSecretsSettings, validateExternalSecretReference } from "@shared/secrets/externalProviders";

test("external secret references validate 1Password and env locators", () => {
  assert.equal(isOnePasswordReference("op://Engineering/Stripe/api_key"), true);
  assert.equal(isOnePasswordReference("not-a-ref"), false);

  const providers = [
    { id: "op1", kind: "onepassword" as const, label: "1Password", enabled: true },
    { id: "env1", kind: "env" as const, label: "Host Env", enabled: true }
  ];
  assert.equal(validateExternalSecretReference({ name: "STRIPE_KEY", purpose: "", providerId: "op1", reference: "op://Eng/Stripe/key", projectId: null }, providers), null);
  assert.match(validateExternalSecretReference({ name: "STRIPE_KEY", purpose: "", providerId: "op1", reference: "bad", projectId: null }, providers) ?? "", /op:\/\//);
  assert.equal(validateExternalSecretReference({ name: "GH_TOKEN", purpose: "", providerId: "env1", reference: "HOST_GH_TOKEN", projectId: null }, providers), null);
});

test("external secret resolver resolves 1Password and env references with workspace scoping", async () => {
  const settings = parseExternalSecretsSettings({
    providers: [
      { id: "op1", kind: "onepassword", label: "1Password", enabled: true, executablePath: "/usr/local/bin/op" },
      { id: "env1", kind: "env", label: "Host Env", enabled: true }
    ],
    references: [
      { name: "API_TOKEN", purpose: "Global token", providerId: "env1", reference: "GLOBAL_API", projectId: null },
      { name: "API_TOKEN", purpose: "Workspace token", providerId: "op1", reference: "op://Work/App/token", projectId: "proj-1" }
    ]
  });

  const resolver = createExternalSecretResolver(() => settings, {
    readOnePassword: async (execPath, ref) => {
      assert.equal(execPath, "/usr/local/bin/op");
      return `resolved:${ref}`;
    },
    readEnv: (name) => (name === "GLOBAL_API" ? "env-secret-value" : undefined),
    now: () => "2026-12-07T00:00:00.000Z"
  });

  assert.equal(await resolver.resolve("API_TOKEN", "proj-1"), "resolved:op://Work/App/token");
  assert.equal(await resolver.resolve("API_TOKEN", "proj-2"), "env-secret-value");
  assert.equal(await resolver.resolve("MISSING", "proj-1"), null);

  const listed = resolver.list("proj-1");
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.name, "API_TOKEN");
  assert.equal(listed[0]?.scope, "workspace");
});
