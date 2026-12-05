import assert from "node:assert/strict";
import test from "node:test";
import { acpMcpServers } from "@main/providers/acp/runMcpServers";
import { codexMcpServersConfig } from "@main/providers/codex/runMcpServers";
import type { RunMcpServer } from "@main/types/nora-tools/noraTools.types";

const servers: RunMcpServer[] = [
  { name: "nora", url: "http://127.0.0.1:1/mcp", token: "n", trustedTools: ["ask_bot"], toolTimeoutSeconds: 960 },
  { name: "linear", url: "http://127.0.0.1:2/connectors/a", token: "g" }
];

test("Codex gets every run server as config overrides, with a timeout only where one is set", () => {
  assert.deepEqual(codexMcpServersConfig(servers), {
    "mcp_servers.nora.enabled": true, "mcp_servers.nora.url": "http://127.0.0.1:1/mcp", "mcp_servers.nora.http_headers": { Authorization: "Bearer n" }, "mcp_servers.nora.tool_timeout_sec": 960,
    "mcp_servers.linear.enabled": true, "mcp_servers.linear.url": "http://127.0.0.1:2/connectors/a", "mcp_servers.linear.http_headers": { Authorization: "Bearer g" }
  });
});

test("ACP agents that advertise HTTP MCP reach run servers directly with a bearer header", () => {
  assert.deepEqual(acpMcpServers(servers, { mcpCapabilities: { http: true } }), [
    { type: "http", name: "nora", url: "http://127.0.0.1:1/mcp", headers: [{ name: "Authorization", value: "Bearer n" }] },
    { type: "http", name: "linear", url: "http://127.0.0.1:2/connectors/a", headers: [{ name: "Authorization", value: "Bearer g" }] }
  ]);
});

test("other ACP agents get every run server as a stdio bridge that carries its target and token in env, never argv", () => {
  const secret = servers.map((server, index) => ({ ...server, token: `run-token-${index}` }));
  for (const capabilities of [{ mcpCapabilities: { http: false } }, {}, undefined]) {
    const bridged = acpMcpServers(secret, capabilities);
    assert.deepEqual(bridged.map((server) => server.name), ["nora", "linear"]);
    bridged.forEach((server, index) => {
      assert.ok(!("type" in server), "stdio servers carry no type");
      if ("type" in server) return;
      assert.equal(server.command, process.execPath);
      assert.match(server.args[0] ?? "", /mcp-stdio-bridge[\\/]cli\.js$/);
      assert.ok(!server.args.some((arg) => arg.includes(secret[index].token) || arg.includes(secret[index].url)));
      assert.deepEqual(Object.fromEntries(server.env.map(({ name, value }) => [name, value])),
        { ELECTRON_RUN_AS_NODE: "1", NORA_MCP_BRIDGE_URL: secret[index].url, NORA_MCP_BRIDGE_TOKEN: secret[index].token });
    });
  }
});
