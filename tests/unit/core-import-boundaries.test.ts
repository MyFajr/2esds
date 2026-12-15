import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

const FORBIDDEN_GLOBALS = new Set([
  "document", "window", "HTMLElement", "MutationObserver",
  "localStorage", "sessionStorage", "fetch", "XMLHttpRequest",
  "WebSocket", "process", "Buffer", "globalThis", "global",
  "Deno", "Bun", "require",
]);

function getCoreFiles(root: string): string[] {
  const output = execFileSync("git", ["ls-files", "--cached", "--", "src/core"], {
    encoding: "utf8",
    cwd: root,
  });
  return output.split("\n").filter((file) => /\.(?:ts|tsx|mts|cts)$/.test(file));
}

function inspectCoreFile(file: string, root: string): string[] {
  const absoluteFile = path.resolve(root, file);
  const coreRoot = path.resolve(root, "src/core");
  const source = readFileSync(absoluteFile, "utf8");
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const violations: string[] = [];
  const report = (message: string) => violations.push(`${file}: ${message}`);

  const inspectModule = (specifier: ts.Expression) => {
    if (!ts.isStringLiteralLike(specifier)) {
      report("non-literal module specifier is not allowed");
      return;
    }
    const moduleName = specifier.text;
    if (!moduleName.startsWith(".")) {
      report(`external import: ${moduleName}`);
      return;
    }
    const resolved = path.resolve(path.dirname(absoluteFile), moduleName);
    const relative = path.relative(coreRoot, resolved);
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      report(`import escapes src/core: ${moduleName}`);
    }
  };

  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      inspectModule(node.moduleSpecifier);
    }
    if (ts.isImportEqualsDeclaration(node)) report("import-equals is not allowed");
    if (ts.isImportTypeNode(node)) report("import() type is not allowed");
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) report("dynamic import is not allowed");
      if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
        report("require() is not allowed");
      }
    }
    if (ts.isIdentifier(node) && FORBIDDEN_GLOBALS.has(node.text)) {
      report(`forbidden host/runtime identifier: ${node.text}`);
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return violations;
}

describe("core architecture boundary", () => {
  it("keeps every tracked core module pure and independent of host, UI, storage and Node APIs", () => {
    const repositoryRoot = process.cwd();
    const coreFiles = getCoreFiles(repositoryRoot);
    const violations = coreFiles.flatMap((file) => inspectCoreFile(file, repositoryRoot));

    expect(coreFiles.length, "src/core must contain tracked TypeScript files").toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});
