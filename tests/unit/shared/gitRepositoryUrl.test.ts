import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeCloneDirectoryName, parseGitRepositoryInput } from "@shared/gitRepositoryUrl";

describe("parseGitRepositoryInput", () => {
  it("parses owner/repo shorthand into a GitHub HTTPS clone URL", () => {
    const parsed = parseGitRepositoryInput("pingdotgg/t3code");
    assert.deepEqual(parsed, {
      cloneUrl: "https://github.com/pingdotgg/t3code.git",
      protocol: "https",
      host: "github.com",
      owner: "pingdotgg",
      repoName: "t3code",
      displayName: "pingdotgg/t3code",
      isGitHub: true
    });
  });

  it("parses scheme-less github.com/owner/repo URLs", () => {
    const parsed = parseGitRepositoryInput("github.com/Citosoft/nora");
    assert.equal(parsed?.cloneUrl, "https://github.com/Citosoft/nora.git");
    assert.equal(parsed?.displayName, "Citosoft/nora");
    assert.equal(parsed?.isGitHub, true);
  });

  it("parses GitHub HTTPS URLs with or without .git and strips web subpaths", () => {
    const plain = parseGitRepositoryInput("https://github.com/Citosoft/nora");
    assert.equal(plain?.cloneUrl, "https://github.com/Citosoft/nora.git");
    assert.equal(plain?.repoName, "nora");

    const withSubpath = parseGitRepositoryInput("https://github.com/Citosoft/nora/tree/main/renderer");
    assert.equal(withSubpath?.cloneUrl, "https://github.com/Citosoft/nora.git");
    assert.equal(withSubpath?.displayName, "Citosoft/nora");

    const withPull = parseGitRepositoryInput("https://github.com/Citosoft/nora/pull/42");
    assert.equal(withPull?.cloneUrl, "https://github.com/Citosoft/nora.git");
  });

  it("parses SCP-style SSH URLs and ssh:// URLs", () => {
    const scp = parseGitRepositoryInput("git@github.com:Citosoft/nora.git");
    assert.deepEqual(scp, {
      cloneUrl: "git@github.com:Citosoft/nora.git",
      protocol: "ssh",
      host: "github.com",
      owner: "Citosoft",
      repoName: "nora",
      displayName: "Citosoft/nora",
      isGitHub: true
    });

    const sshUrl = parseGitRepositoryInput("ssh://git@github.com/Citosoft/nora");
    assert.equal(sshUrl?.cloneUrl, "ssh://git@github.com/Citosoft/nora.git");
    assert.equal(sshUrl?.protocol, "ssh");
    assert.equal(sshUrl?.isGitHub, true);
  });

  it("parses non-GitHub HTTPS/SSH remotes and marks isGitHub as false", () => {
    const gitlab = parseGitRepositoryInput("https://gitlab.com/group/subgroup/app.git");
    assert.equal(gitlab?.cloneUrl, "https://gitlab.com/group/subgroup/app.git");
    assert.equal(gitlab?.owner, "group/subgroup");
    assert.equal(gitlab?.repoName, "app");
    assert.equal(gitlab?.isGitHub, false);
  });

  it("rejects empty, leading-dash, file://, ext::, and malformed inputs", () => {
    assert.equal(parseGitRepositoryInput(""), null);
    assert.equal(parseGitRepositoryInput("   "), null);
    assert.equal(parseGitRepositoryInput("--upload-pack=evil"), null);
    assert.equal(parseGitRepositoryInput("file:///tmp/repo"), null);
    assert.equal(parseGitRepositoryInput("ext::sh -c evil"), null);
    assert.equal(parseGitRepositoryInput("https://github.com/only-owner"), null);
    assert.equal(parseGitRepositoryInput("/Users/daniel/dev/nora"), null);
    assert.equal(parseGitRepositoryInput("owner/repo with spaces"), null);
  });
});

describe("normalizeCloneDirectoryName", () => {
  it("accepts valid single-segment directory names", () => {
    assert.equal(normalizeCloneDirectoryName("nora-oss"), "nora-oss");
    assert.equal(normalizeCloneDirectoryName("  my_app.v2  "), "my_app.v2");
  });

  it("rejects path traversal and unsafe directory names", () => {
    assert.equal(normalizeCloneDirectoryName(""), null);
    assert.equal(normalizeCloneDirectoryName("."), null);
    assert.equal(normalizeCloneDirectoryName(".."), null);
    assert.equal(normalizeCloneDirectoryName("../escape"), null);
    assert.equal(normalizeCloneDirectoryName("nested/path"), null);
    assert.equal(normalizeCloneDirectoryName("nested\\path"), null);
    assert.equal(normalizeCloneDirectoryName("-leading-dash"), null);
  });
});
