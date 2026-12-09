import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type JsonObject = Record<string, unknown>;

function readSchema(path: string): JsonObject {
	return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as JsonObject;
}

function object(value: unknown): JsonObject {
	expect(value).toBeTypeOf("object");
	expect(value).not.toBeNull();
	return value as JsonObject;
}

function resolvePointer(root: unknown, pointer: string): unknown {
	if (!pointer.startsWith("#/")) throw new Error(`Unsupported local pointer: ${pointer}`);
	return pointer
		.slice(2)
		.split("/")
		.reduce<unknown>((current, raw) => {
			const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
			return object(current)[key];
		}, root);
}

function collectRefs(value: unknown, output: string[] = []): string[] {
	if (Array.isArray(value)) {
		for (const child of value) collectRefs(child, output);
	} else if (typeof value === "object" && value !== null) {
		for (const [key, child] of Object.entries(value)) {
			if (key === "$ref" && typeof child === "string") output.push(child);
			else collectRefs(child, output);
		}
	}
	return output;
}

describe("canonical Draft 2020-12 schema documents", () => {
	const palette = readSchema("../../schemas/palette-v2.schema.json");
	const background = readSchema("../../schemas/background-v1.schema.json");
	const callout = readSchema("../../schemas/callout-v12-contract.schema.json");

	it("declares the correct dialect and stable, distinct identifiers", () => {
		for (const schema of [palette, background, callout]) {
			expect(schema["$schema"]).toBe("https://json-schema.org/draft/2020-12/schema");
			expect(schema["$id"]).toMatch(/^https:\/\/2esds\.local\/schemas\//);
		}
		expect(new Set([palette["$id"], background["$id"], callout["$id"]]).size).toBe(3);
	});

	it("defines Palette v2 with the exact 30 semantic IDs and runtime field names", () => {
		const required = object(palette["required"]);
		const roles = object(palette["properties"]);
		const semanticRoles = object(roles["semanticRoles"]);
		const roleProperties = object(semanticRoles["properties"]);
		const ids = [
			"st-le",
			"st-fo",
			"st-lt",
			"st-so",
			"st-pr",
			"st-tr",
			"st-te",
			"st-mi",
			"st-de",
			"st-fa",
			"st-im",
			"st-no",
			"st-ac",
			"st-qt",
			"st-ar",
			"st-ct",
			"st-pe",
			"st-ri",
			"st-co",
			"st-sc",
			"st-ca",
			"st-nu",
			"st-da",
			"st-ex",
			"st-wa",
			"st-qu",
			"st-su",
			"st-rs",
			"st-ev",
			"st-td",
		];
		expect(required).toContain("paletteVersion");
		expect(required).toContain("semanticRoles");
		expect(roles["roleColors"]).toBeUndefined();
		expect(semanticRoles["required"]).toEqual(ids);
		expect(Object.keys(roleProperties).sort()).toEqual([...ids].sort());
		expect(semanticRoles["additionalProperties"]).toBe(false);
		const defs = object(palette["$defs"]);
		const role = object(defs["semanticRole"]);
		const roleFields = object(role["properties"]);
		expect(object(roleFields["size"])["type"]).toBe("number");
		expect(roleFields["color"]).toBeDefined();
	});

	it("defines Background v1 with composition.layers and mandatory fallback", () => {
		const required = object(background["required"]);
		const properties = object(background["properties"]);
		const composition = object(properties["composition"]);
		const compositionProperties = object(composition["properties"]);
		expect(required).toContain("backgroundVersion");
		expect(required).toContain("composition");
		expect(required).toContain("fallback");
		expect(object(compositionProperties["layers"])["type"]).toBe("array");
		expect(properties["layers"]).toBeUndefined();
	});

	it("covers Callout v1.2 geometry and reuses family definitions", () => {
		const defs = object(callout["$defs"]);
		const family = object(defs["familyStyle"]);
		const fields = object(family["properties"]);
		const border = object(fields["border"]);
		const borderFields = object(border["properties"]);
		expect(object(borderFields["mode"])["enum"]).toContain("sides");
		expect(fields["density"]).toBeDefined();
		const typography = object(fields["typography"]);
		expect(object(object(typography["properties"])["titleAlign"])["enum"]).toEqual([
			"start",
			"center",
			"end",
		]);
		expect(object(typography["properties"])["bodyLineHeight"]).toBeDefined();
		const spacing = object(fields["spacing"]);
		const spacingProperties = object(spacing["properties"]);
		expect(spacingProperties["headerPaddingXPx"]).toBeDefined();
		expect(spacingProperties["headerPaddingYPx"]).toBeDefined();
		expect(spacingProperties["contentPaddingXPx"]).toBeDefined();
		expect(spacingProperties["contentPaddingYPx"]).toBeDefined();
		const layout = object(fields["layout"]);
		const layoutProperties = object(object(defs["layout"])["properties"]);
		expect(layout["$ref"]).toBe("#/$defs/layout");
		expect(layoutProperties["maxWidthPx"]).toBeDefined();
		expect(object(layoutProperties["align"])["enum"]).toEqual(["start", "center", "end"]);
		expect(object(object(callout["properties"])["families"])["additionalProperties"]).toEqual({
			$ref: "#/$defs/familyStyle",
		});
	});

	it("keeps every local schema reference resolvable", () => {
		for (const schema of [palette, background, callout]) {
			for (const ref of collectRefs(schema)) {
				if (ref.startsWith("#/")) expect(resolvePointer(schema, ref), ref).toBeDefined();
			}
		}
		expect(object(object(palette["properties"])["callouts"])["$ref"]).toBe(callout["$id"]);
	});
});
