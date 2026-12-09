import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { validateBackgroundV1 } from "../../src/core/background";
import { validatePaletteV2 } from "../../src/core/palette";
import { parseCalloutContract } from "../../src/core/visualization/callout-contract";
import { describe, expect, it } from "vitest";

type JsonObject = Record<string, unknown>;

function readSchema(path: string): JsonObject {
	return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as JsonObject;
}

function readFixture(path: string): unknown {
	return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as unknown;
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

describe("Draft 2020-12 schema and runtime conformance", () => {
	const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
	const paletteSchema = readSchema("../../schemas/palette-v2.schema.json") as never;
	const backgroundSchema = readSchema("../../schemas/background-v1.schema.json") as never;
	const calloutSchema = readSchema("../../schemas/callout-v12-contract.schema.json") as never;
	ajv.addSchema(calloutSchema);
	const validatePaletteSchema = ajv.compile(paletteSchema);
	const validateBackgroundSchema = ajv.compile(backgroundSchema);
	const validateCalloutSchema = ajv.compile(calloutSchema);

	it("validates every canonical schema against the actual Draft 2020-12 meta-schema", () => {
		expect(ajv.validateSchema(paletteSchema)).toBe(true);
		expect(ajv.validateSchema(backgroundSchema)).toBe(true);
		expect(ajv.validateSchema(calloutSchema)).toBe(true);
	});

	it("keeps Palette v2 schema and runtime decisions aligned on shared fixtures", () => {
		const valid = readFixture("../fixtures/palettes/valid-palette-v2-stage2-ids.json");
		const invalidVersion = readFixture("../fixtures/palettes/invalid-schema-major.json");
		for (const fixture of [valid, invalidVersion]) {
			expect(validatePaletteSchema(fixture)).toBe(validatePaletteV2(fixture).ok);
		}
		expect(validatePaletteSchema(valid)).toBe(true);
		expect(validatePaletteSchema(invalidVersion)).toBe(false);
	});

	it("keeps Background v1 schema and runtime decisions aligned on shared fixtures", () => {
		const valid = readFixture("../fixtures/backgrounds/valid-background-multi-layer.json");
		const invalid = { ...object(valid) };
		delete invalid["fallback"];
		for (const fixture of [valid, invalid]) {
			expect(validateBackgroundSchema(fixture)).toBe(validateBackgroundV1(fixture).ok);
		}
		expect(validateBackgroundSchema(valid)).toBe(true);
		expect(validateBackgroundSchema(invalid)).toBe(false);
	});

	it("keeps Callout v1.2 schema and typed parser decisions aligned", () => {
		const valid = {
			defaults: {
				typography: { titleAlign: "center", bodyLineHeight: 1.45 },
				border: {
					mode: "sides",
					start: { widthPx: 1, style: "solid", color: "#334455", opacity: 1 },
				},
			},
			families: {
				note: {
					headerSurface: { type: "solid", color: "#112233" },
					contentSurface: { type: "alpha", color: "#223344", alpha: 0.8 },
					spacing: {
						headerPaddingXPx: 12,
						headerPaddingYPx: 8,
						contentPaddingXPx: 12,
						contentPaddingYPx: 8,
					},
				},
			},
		};
		const invalid = {
			families: {
				note: {
					typography: { titleAlign: "middle" },
					surface: { type: "solid", color: "expression(alert(1))" },
				},
			},
		};
		const runtimeAccepts = (value: Record<string, unknown>) =>
			parseCalloutContract(value).issues.length === 0;
		expect(validateCalloutSchema(valid)).toBe(runtimeAccepts(valid));
		expect(validateCalloutSchema(invalid)).toBe(runtimeAccepts(invalid));
		expect(validateCalloutSchema(valid)).toBe(true);
		expect(validateCalloutSchema(invalid)).toBe(false);
	});

	it("resolves the external Palette-to-Callout schema reference", () => {
		const paletteFixture = object(
			readFixture("../fixtures/palettes/valid-palette-v2-stage2-ids.json"),
		);
		const nested = {
			...paletteFixture,
			callouts: { families: { note: { typography: { titleAlign: "center" } } } },
		};
		expect(validatePaletteSchema(nested)).toBe(true);
		expect(validatePaletteV2(nested).ok).toBe(true);
	});
});

describe("package manifest and library preferences schemas (F06 expansion)", () => {
	const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
	const manifestSchema = readSchema("../../schemas/package-manifest.schema.json") as never;
	const preferencesSchema = readSchema("../../schemas/library-preferences.schema.json") as never;
	const validateManifest = ajv.compile(manifestSchema);
	const validatePreferences = ajv.compile(preferencesSchema);

	it("declares Draft 2020-12 dialect and stable identifiers", () => {
		for (const schema of [manifestSchema, preferencesSchema] as Array<
			Record<string, unknown>
		>) {
			expect(schema["$schema"]).toBe("https://json-schema.org/draft/2020-12/schema");
			expect(String(schema["$id"])).toMatch(/^https:\/\/2esds\.local\/schemas\//);
		}
		expect(manifestSchema["$id"]).not.toBe(preferencesSchema["$id"]);
	});

	it("validates package-manifest and library-preferences against the meta-schema", () => {
		expect(ajv.validateSchema(manifestSchema)).toBe(true);
		expect(ajv.validateSchema(preferencesSchema)).toBe(true);
	});

	it("accepts a minimal valid PackageManifest and rejects broken shapes", () => {
		const valid = {
			packageId: "pkg-1",
			packageVersion: 1,
			schemaVersion: 2,
			createdAt: 1,
			entries: [
				{
					stableId: "pal-1",
					type: "palette",
					schemaVersion: 2,
					relativePath: "records/pal-1.json",
					byteSize: 12,
					integrityToken: "abc",
					integrityAlgorithm: "SHA-256",
				},
			],
			stateIntegrity: "deadbeef",
			stateIntegrityAlgorithm: "SHA-256",
		};
		expect(validateManifest(valid)).toBe(true);

		expect(validateManifest({ ...valid, packageVersion: 2 })).toBe(false);
		expect(validateManifest({ ...valid, packageId: "" })).toBe(false);
		expect(
			validateManifest({
				...valid,
				entries: [{ ...valid.entries[0], type: "note" }],
			}),
		).toBe(false);
	});

	it("accepts default LibraryPreferences and rejects unknown density/sort", () => {
		const valid = {
			palette: {
				density: "medium",
				itemSort: "updatedAt",
				categorySort: "manual",
				searchScope: "library",
			},
			background: {
				density: "list",
				itemSort: "name",
				categorySort: "name-asc",
				searchScope: "category",
			},
		};
		expect(validatePreferences(valid)).toBe(true);
		expect(
			validatePreferences({
				...valid,
				palette: { ...valid.palette, density: "comfortable" },
			}),
		).toBe(false);
		expect(
			validatePreferences({
				...valid,
				background: { ...valid.background, itemSort: "not-a-sort" },
			}),
		).toBe(false);
	});

	it("keeps local $ref pointers resolvable in the new schemas", () => {
		for (const schema of [manifestSchema, preferencesSchema] as Array<
			Record<string, unknown>
		>) {
			for (const ref of collectRefs(schema)) {
				if (ref.startsWith("#/")) expect(resolvePointer(schema, ref), ref).toBeDefined();
			}
		}
	});
});


describe("activity-event and recent-event schemas (F06 library-storage slice)", () => {
	const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
	const activitySchema = readSchema("../../schemas/activity-event.schema.json") as never;
	const recentSchema = readSchema("../../schemas/recent-event.schema.json") as never;
	const validateActivity = ajv.compile(activitySchema);
	const validateRecent = ajv.compile(recentSchema);

	it("validates activity-event and recent-event against Draft 2020-12 meta-schema", () => {
		expect(ajv.validateSchema(activitySchema)).toBe(true);
		expect(ajv.validateSchema(recentSchema)).toBe(true);
	});

	it("accepts a valid ActivityEvent and rejects unknown result/source", () => {
		const valid = {
			id: "act-1",
			operationId: "op-1",
			at: 1,
			operation: "move-category",
			result: "success",
			recordKind: "palette",
			recordId: "p1",
			displayName: "P1",
			description: "moved",
			beforeHash: null,
			afterHash: null,
			reversible: true,
			undoRef: "palette:p1",
			source: "ui",
		};
		expect(validateActivity(valid)).toBe(true);
		expect(validateActivity({ ...valid, result: "ok" })).toBe(false);
		expect(validateActivity({ ...valid, source: "cli" })).toBe(false);
	});

	it("accepts a valid RecentEvent and rejects unknown kind/eventType", () => {
		const valid = {
			id: "r1",
			recordId: "p1",
			kind: "palette",
			eventType: "apply",
			at: 10,
		};
		expect(validateRecent(valid)).toBe(true);
		expect(validateRecent({ ...valid, kind: "category" })).toBe(false);
		expect(validateRecent({ ...valid, eventType: "edit" })).toBe(false);
	});
});
