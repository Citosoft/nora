#!/usr/bin/env node
/**
 * Ensures the runtime a headless host will start can load without Electron: nothing reachable at run time from these
 * entry points may import it. Type-only imports are erased, so they are allowed.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const entries = [
  "main/helpers/nativeRuntime.ts",
  "main/orchestrator.ts",
  "main/appSettingsStore.ts",
  "main/server/cli.ts"
];

function resolveModule(from, specifier) {
  const base = specifier.startsWith("@main/") ? join(root, "main", specifier.slice(6))
    : specifier.startsWith("@shared/") ? join(root, "shared", specifier.slice(8))
    : specifier.startsWith(".") ? resolve(dirname(from), specifier) : null;
  if (!base) return null;
  const stem = base.replace(/\.js$/, "");
  return [`${stem}.ts`, `${stem}.tsx`, join(stem, "index.ts")].find(existsSync) ?? null;
}

const isTypeOnly = (node) => {
  if (ts.isExportDeclaration(node)) return node.isTypeOnly;
  const clause = node.importClause;
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  const named = clause.namedBindings;
  return !clause.name && !!named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((entry) => entry.isTypeOnly);
};

function runtimeImports(file) {
  const found = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && !isTypeOnly(node)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteral(node.arguments[0])
      && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest));
  return found;
}

const importedBy = new Map(entries.map((entry) => [join(root, entry), null]));
const offenders = [];
// A Map visits keys added while iterating, so this walks the whole graph.
for (const file of importedBy.keys()) {
  for (const specifier of runtimeImports(file)) {
    if (specifier === "electron" || specifier.startsWith("electron/")) { offenders.push(file); continue; }
    const target = resolveModule(file, specifier);
    if (target && !importedBy.has(target)) importedBy.set(target, file);
  }
}

if (offenders.length) {
  console.error("The runtime must load without Electron. Inject these through the runtime's options instead:");
  for (const offender of new Set(offenders)) {
    const chain = [];
    for (let file = offender; file; file = importedBy.get(file)) chain.push(relative(root, file).replaceAll("\\", "/"));
    console.error(`  - ${chain.join(" <- ")}`);
  }
  process.exit(1);
}
console.log(`checkRuntimeImports: ok (${importedBy.size} modules checked)`);
