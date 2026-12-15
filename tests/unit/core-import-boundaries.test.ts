import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

const FORBIDDEN_GLOBALS = new Set([
	"document",
	"window",
	"HTMLElement",
	"MutationObserver",
	"localStorage",
	"sessionStorage",
	"fetch",
	"XMLHttpRequest",
	"WebSocket",
	"process",
	"Buffer",
	"globalThis",
	"global",
	"Deno",
	"Bun",
	"require",
]);

function getCoreFiles(root: string): string[] {
	const output = execFileSync("git", ["ls-files", "--cached", "--", "src/core"], {
		encoding: "utf8",
		cwd: root,
	});
	return output.split("\n").filter((file) => /\.(?:ts|tsx|mts|cts)$/.test(file));
}

function inspectCoreFile(file: string, root: string): string[] {
	return inspectCoreSource(file, readFileSync(path.resolve(root, file), "utf8"), root);
}

function inspectCoreSource(file: string, source: string, root: string): string[] {
	const absoluteFile = path.resolve(root, file);
	const coreRoot = path.resolve(root, "src/core");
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
		if (
			relative === ".." ||
			relative.startsWith(`..${path.sep}`) ||
			path.isAbsolute(relative)
		) {
			report(`import escapes src/core: ${moduleName}`);
		}
	};

	const visit = (node: ts.Node) => {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier
		) {
			inspectModule(node.moduleSpecifier);
		}
		if (ts.isImportEqualsDeclaration(node)) report("import-equals is not allowed");
		if (ts.isImportTypeNode(node)) report("import() type is not allowed");
		if (ts.isCallExpression(node)) {
			if (node.expression.kind === ts.SyntaxKind.ImportKeyword)
				report("dynamic import is not allowed");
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

describe("core boundary scanner", () => {
	const root = process.cwd();
	const fixture = "src/core/__boundary_fixture__.ts";

	it("rejects package imports and imports that escape src/core", () => {
		expect(inspectCoreSource(fixture, 'import value from "obsidian";', root)).toContain(
			`${fixture}: external import: obsidian`,
		);
		expect(inspectCoreSource(fixture, 'import value from "../../outside";', root)).toContain(
			`${fixture}: import escapes src/core: ../../outside`,
		);
	});

	it("rejects dynamic imports, import types and require", () => {
		const source = [
			'const lazy = import("./lazy");',
			'type NodeApi = import("node:fs").Stats;',
			'const nodeApi = require("node:fs");',
		].join("\n");
		const violations = inspectCoreSource(fixture, source, root);
		expect(violations).toContain(`${fixture}: dynamic import is not allowed`);
		expect(violations).toContain(`${fixture}: import() type is not allowed`);
		expect(violations).toContain(`${fixture}: require() is not allowed`);
	});

	it("rejects host globals but permits relative imports inside src/core", () => {
		expect(inspectCoreSource(fixture, "const title = document.title;", root)).toContain(
			`${fixture}: forbidden host/runtime identifier: document`,
		);
		expect(inspectCoreSource(fixture, 'import { value } from "./value";', root)).toEqual([]);
	});
});

describe("core architecture boundary", () => {
	it("keeps every tracked core module pure and independent of host, UI, storage and Node APIs", () => {
		const repositoryRoot = process.cwd();
		const coreFiles = getCoreFiles(repositoryRoot);
		const violations = coreFiles.flatMap((file) => inspectCoreFile(file, repositoryRoot));

		expect(coreFiles.length, "src/core must contain tracked TypeScript files").toBeGreaterThan(
			0,
		);
		expect(violations).toEqual([]);
	});
});
