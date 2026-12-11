import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SOURCE_ROOT = resolve(process.cwd(), "src");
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

function runtimeModuleSpecifier(node: ts.Node): string | null {
	if (ts.isImportDeclaration(node)) {
		if (!ts.isStringLiteralLike(node.moduleSpecifier)) return null;
		const clause = node.importClause;
		if (clause === undefined) return node.moduleSpecifier.text;
		if (clause.isTypeOnly) return null;
		if (clause.name !== undefined) return node.moduleSpecifier.text;

		const bindings = clause.namedBindings;
		if (bindings === undefined) return null;
		if (ts.isNamespaceImport(bindings)) return node.moduleSpecifier.text;
		return bindings.elements.some((element) => !element.isTypeOnly)
			? node.moduleSpecifier.text
			: null;
	}

	if (ts.isExportDeclaration(node)) {
		if (node.moduleSpecifier === undefined || !ts.isStringLiteralLike(node.moduleSpecifier)) {
			return null;
		}
		if (node.isTypeOnly) return null;
		if (
			node.exportClause !== undefined &&
			ts.isNamedExports(node.exportClause) &&
			node.exportClause.elements.every((element) => element.isTypeOnly)
		) {
			return null;
		}
		return node.moduleSpecifier.text;
	}

	if (ts.isImportEqualsDeclaration(node)) {
		if (node.isTypeOnly || !ts.isExternalModuleReference(node.moduleReference)) return null;
		const expression = node.moduleReference.expression;
		return expression !== undefined && ts.isStringLiteralLike(expression)
			? expression.text
			: null;
	}

	if (
		ts.isCallExpression(node) &&
		node.expression.kind === ts.SyntaxKind.ImportKeyword &&
		node.arguments.length === 1
	) {
		const argument = node.arguments[0];
		return argument !== undefined && ts.isStringLiteralLike(argument) ? argument.text : null;
	}

	return null;
}

function resolveRelativeSource(
	importer: string,
	specifier: string,
	sourceFiles: ReadonlySet<string>,
): string | null {
	if (!specifier.startsWith(".")) return null;

	const base = resolve(dirname(importer), specifier);
	const extension = extname(base);
	const candidates = [base];

	if (extension === ".js") {
		const withoutJs = base.slice(0, -".js".length);
		candidates.push(`${withoutJs}.ts`, `${withoutJs}.tsx`);
	} else if (extension === "") {
		candidates.push(
			`${base}.ts`,
			`${base}.tsx`,
			join(base, "index.ts"),
			join(base, "index.tsx"),
		);
	}

	return candidates.find((candidate) => sourceFiles.has(candidate)) ?? null;
}

function findRuntimeImportCycle(files: readonly string[]): string[] | null {
	const sourceFileSet = new Set(files);
	const graph = new Map<string, string[]>();

	for (const file of files) {
		const source = ts.createSourceFile(
			file,
			readFileSync(file, "utf8"),
			ts.ScriptTarget.Latest,
			true,
		);
		const dependencies = new Set<string>();

		const visitNode = (node: ts.Node): void => {
			const specifier = runtimeModuleSpecifier(node);
			if (specifier !== null) {
				const dependency = resolveRelativeSource(file, specifier, sourceFileSet);
				if (dependency !== null) dependencies.add(dependency);
			}
			ts.forEachChild(node, visitNode);
		};

		visitNode(source);
		graph.set(file, [...dependencies].sort());
	}

	const activeIndex = new Map<string, number>();
	const visited = new Set<string>();
	const stack: string[] = [];

	const visit = (file: string): string[] | null => {
		const active = activeIndex.get(file);
		if (active !== undefined) return [...stack.slice(active), file];
		if (visited.has(file)) return null;

		activeIndex.set(file, stack.length);
		stack.push(file);

		for (const dependency of graph.get(file) ?? []) {
			const cycle = visit(dependency);
			if (cycle !== null) return cycle;
		}

		stack.pop();
		activeIndex.delete(file);
		visited.add(file);
		return null;
	};

	for (const file of files) {
		const cycle = visit(file);
		if (cycle !== null) return cycle;
	}
	return null;
}

describe("production runtime import graph", () => {
	it("contains no runtime import cycles", () => {
		const files = collectSourceFiles(SOURCE_ROOT);
		const cycle = findRuntimeImportCycle(files);
		const readableCycle = cycle?.map((file) => file.slice(SOURCE_ROOT.length + 1));
		expect(readableCycle ?? null, readableCycle?.join(" -> ")).toBeNull();
	});
});
