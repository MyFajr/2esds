import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SOURCE_ROOT = resolve(process.cwd(), "src");
const PERSISTENCE_ADAPTER = resolve(
	SOURCE_ROOT,
	"features/persistence/plugin-data-adapter.ts",
);
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);

function collectSourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true })
		.flatMap((entry) => {
			const path = join(directory, entry.name);
			if (entry.isDirectory()) return collectSourceFiles(path);
			return SOURCE_EXTENSIONS.has(extname(path)) ? [path] : [];
		})
		.sort();
}

function findOutOfAdapterStorageCalls(files: readonly string[]): string[] {
	const violations: string[] = [];

	for (const file of files) {
		if (file === PERSISTENCE_ADAPTER) continue;
		const source = ts.createSourceFile(
			file,
			readFileSync(file, "utf8"),
			ts.ScriptTarget.Latest,
			true,
		);

		const visitNode = (node: ts.Node): void => {
			if (
				ts.isCallExpression(node) &&
				ts.isPropertyAccessExpression(node.expression) &&
				(node.expression.name.text === "loadData" ||
					node.expression.name.text === "saveData")
			) {
				const location = source.getLineAndCharacterOfPosition(node.getStart(source));
				violations.push(
					`${relative(SOURCE_ROOT, file)}:${location.line + 1}:${node.expression.name.text}`,
				);
			}
			ts.forEachChild(node, visitNode);
		};

		visitNode(source);
	}

	return violations.sort();
}

describe("plugin data persistence boundary", () => {
	it("keeps host loadData/saveData calls inside the persistence adapter", () => {
		const violations = findOutOfAdapterStorageCalls(collectSourceFiles(SOURCE_ROOT));
		expect(violations, violations.join("\n")).toEqual([]);
	});
});
