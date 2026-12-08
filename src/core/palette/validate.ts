/**
 * Palette Schema v2 runtime validator.
 * Pure: no Obsidian, DOM, or Node APIs beyond what Vitest provides.
 *
 * Rules from schemas/palette-schema-v2.md:
 * - schemaVersion "2.0", type "esds-palette"
 * - forbidden: background, background.layers, backgroundId
 * - semanticRoles: exactly the 30 Stage-2 IDs (source of truth: semantic-classes/ids)
 * - colours: #RGB / #RRGGBB / #RRGGBBAA or rgba(r,g,b,a) or $token.path
 * - no var(--obsidian-*), no raw CSS fragments
 */

import { semanticClassIds, isSemanticClassId, type SemanticClassId } from "../semantic-classes/ids";
import type { PaletteV2, PaletteColorRole, ValidationIssue, ValidationResult } from "./types";

const FORBIDDEN_TOP_LEVEL = new Set(["background", "backgroundId"]);

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGBA_RE =
	/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))\s*\)$/;
const TOKEN_RE = /^\$[a-zA-Z][a-zA-Z0-9_.]*$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAllowedColor(value: string): boolean {
	if (HEX_RE.test(value)) return true;
	if (TOKEN_RE.test(value)) return true;
	const m = RGBA_RE.exec(value);
	if (!m) return false;
	const r = Number(m[1]);
	const g = Number(m[2]);
	const b = Number(m[3]);
	if (r > 255 || g > 255 || b > 255) return false;
	return true;
}

function looksLikeRawCssOrThemeVar(value: string): boolean {
	const v = value.toLowerCase();
	if (v.includes("var(--")) return true;
	if (v.includes("url(")) return true;
	if (v.includes("expression(")) return true;
	if (v.includes("<script")) return true;
	return false;
}

function issue(
	code: string,
	severity: ValidationIssue["severity"],
	path: string,
	message: string,
	safeAction?: string,
): ValidationIssue {
	return { code, severity, path, message, ...(safeAction ? { safeAction } : {}) };
}

/**
 * Validate unknown JSON against Palette Schema v2.
 * Returns a typed PaletteV2 only when ok === true.
 */
export function validatePaletteV2(input: unknown): ValidationResult<PaletteV2> {
	const issues: ValidationIssue[] = [];

	if (!isPlainObject(input)) {
		return {
			ok: false,
			issues: [
				issue("PALETTE_NOT_OBJECT", "error", "", "Palette must be a JSON object", "reject"),
			],
		};
	}

	// Forbidden background fields (any presence → error)
	for (const key of FORBIDDEN_TOP_LEVEL) {
		if (key in input) {
			issues.push(
				issue(
					"PALETTE_FORBIDDEN_BACKGROUND",
					"error",
					key,
					`Field "${key}" is forbidden in Palette Schema v2 (background is a separate system)`,
					"reject-or-migrate",
				),
			);
		}
	}
	if (isPlainObject(input["background"])) {
		// already caught by top-level key, but keep explicit
	}

	// schemaVersion
	const schemaVersion = input["schemaVersion"];
	if (schemaVersion !== "2.0") {
		issues.push(
			issue(
				"PALETTE_SCHEMA_VERSION",
				"error",
				"schemaVersion",
				`Expected schemaVersion "2.0", got ${JSON.stringify(schemaVersion)}`,
				"reject",
			),
		);
	}

	// type
	const type = input["type"];
	if (type !== "esds-palette") {
		issues.push(
			issue(
				"PALETTE_TYPE",
				"error",
				"type",
				`Expected type "esds-palette", got ${JSON.stringify(type)}`,
				"reject",
			),
		);
	}

	// id, name, paletteVersion
	const id = input["id"];
	if (typeof id !== "string" || id.trim() === "") {
		issues.push(issue("PALETTE_ID", "error", "id", "id must be a non-empty string", "reject"));
	}
	const name = input["name"];
	if (typeof name !== "string" || name.trim() === "") {
		issues.push(
			issue("PALETTE_NAME", "error", "name", "name must be a non-empty string", "reject"),
		);
	}
	const paletteVersion = input["paletteVersion"];
	if (typeof paletteVersion !== "string" || paletteVersion.trim() === "") {
		issues.push(
			issue(
				"PALETTE_VERSION",
				"error",
				"paletteVersion",
				"paletteVersion must be a non-empty string",
				"reject",
			),
		);
	}

	// semanticRoles — must be object with exactly the 30 Stage-2 IDs
	const rolesRaw = input["semanticRoles"];
	const normalizedRoles: Partial<Record<SemanticClassId, PaletteColorRole>> = {};

	if (!isPlainObject(rolesRaw)) {
		issues.push(
			issue(
				"PALETTE_ROLES_MISSING",
				"error",
				"semanticRoles",
				"semanticRoles must be an object with exactly 30 Stage-2 class IDs",
				"reject",
			),
		);
	} else {
		const keys = Object.keys(rolesRaw);
		const extra: string[] = [];
		const missing: string[] = [];

		for (const k of keys) {
			if (!isSemanticClassId(k)) {
				extra.push(k);
			}
		}
		for (const id of semanticClassIds) {
			if (!(id in rolesRaw)) {
				missing.push(id);
			}
		}

		if (extra.length > 0) {
			issues.push(
				issue(
					"PALETTE_ROLES_UNKNOWN_ID",
					"error",
					"semanticRoles",
					`Unknown semantic class IDs (not in Stage-2 registry): ${extra.sort().join(", ")}`,
					"reject",
				),
			);
		}
		if (missing.length > 0) {
			issues.push(
				issue(
					"PALETTE_ROLES_MISSING_ID",
					"error",
					"semanticRoles",
					`Missing Stage-2 semantic class IDs: ${missing.join(", ")}`,
					"reject",
				),
			);
		}

		for (const classId of semanticClassIds) {
			if (!(classId in rolesRaw)) continue;
			const role = rolesRaw[classId];
			if (!isPlainObject(role)) {
				issues.push(
					issue(
						"PALETTE_ROLE_SHAPE",
						"error",
						`semanticRoles.${classId}`,
						"Role must be an object",
						"reject",
					),
				);
				continue;
			}
			const color = role["color"];
			if (typeof color !== "string") {
				issues.push(
					issue(
						"PALETTE_ROLE_COLOR_TYPE",
						"error",
						`semanticRoles.${classId}.color`,
						"color must be a string",
						"reject",
					),
				);
				continue;
			}
			if (looksLikeRawCssOrThemeVar(color)) {
				issues.push(
					issue(
						"PALETTE_ROLE_COLOR_FORBIDDEN",
						"error",
						`semanticRoles.${classId}.color`,
						"color must not contain theme variables, url(), or script",
						"reject",
					),
				);
				continue;
			}
			if (!isAllowedColor(color)) {
				issues.push(
					issue(
						"PALETTE_ROLE_COLOR_FORMAT",
						"error",
						`semanticRoles.${classId}.color`,
						`color format not allowed: ${color}`,
						"reject",
					),
				);
				continue;
			}
			const roleOut: {
				color: string;
				weight?: number;
				size?: number;
				surface?: string;
				accent?: string;
			} = { color };
			const weight = role["weight"];
			if (
				typeof weight === "number" &&
				Number.isFinite(weight) &&
				weight > 0 &&
				weight <= 1000
			) {
				roleOut.weight = weight;
			} else if (weight !== undefined) {
				issues.push(
					issue(
						"PALETTE_ROLE_WEIGHT",
						"warning",
						`semanticRoles.${classId}.weight`,
						"weight must be a finite number in (0, 1000]; ignored",
						"skip",
					),
				);
			}
			const size = role["size"];
			if (typeof size === "number" && Number.isFinite(size) && size > 0 && size <= 200) {
				roleOut.size = size;
			} else if (size !== undefined) {
				issues.push(
					issue(
						"PALETTE_ROLE_SIZE",
						"warning",
						`semanticRoles.${classId}.size`,
						"size must be a finite number in (0, 200]; ignored",
						"skip",
					),
				);
			}
			const surface = role["surface"];
			if (
				typeof surface === "string" &&
				surface.length > 0 &&
				!looksLikeRawCssOrThemeVar(surface) &&
				isAllowedColor(surface)
			) {
				roleOut.surface = surface;
			} else if (surface !== undefined) {
				issues.push(
					issue(
						"PALETTE_ROLE_SURFACE",
						"warning",
						`semanticRoles.${classId}.surface`,
						"surface must be an allowed color string; ignored",
						"skip",
					),
				);
			}
			const accent = role["accent"];
			if (
				typeof accent === "string" &&
				accent.length > 0 &&
				!looksLikeRawCssOrThemeVar(accent) &&
				isAllowedColor(accent)
			) {
				roleOut.accent = accent;
			} else if (accent !== undefined) {
				issues.push(
					issue(
						"PALETTE_ROLE_ACCENT",
						"warning",
						`semanticRoles.${classId}.accent`,
						"accent must be an allowed color string; ignored",
						"skip",
					),
				);
			}
			normalizedRoles[classId] = roleOut;
		}
	}
	// Optional description / author — type check only
	if (
		"description" in input &&
		input["description"] !== undefined &&
		typeof input["description"] !== "string"
	) {
		issues.push(
			issue(
				"PALETTE_DESCRIPTION_TYPE",
				"error",
				"description",
				"description must be a string",
				"reject",
			),
		);
	}

	const hasError = issues.some((i) => i.severity === "error");
	if (hasError) {
		return { ok: false, issues };
	}

	// At this point roles are complete. Build required fields first, then
	// attach optionals only when present (exactOptionalPropertyTypes).
	const value: PaletteV2 = {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: String(id),
		name: String(name),
		paletteVersion: String(paletteVersion),
		semanticRoles: normalizedRoles as Record<SemanticClassId, PaletteColorRole>,
	};

	const extras: Record<string, unknown> = {};
	if (typeof input["description"] === "string") {
		extras["description"] = input["description"];
	}
	if (typeof input["author"] === "string") {
		extras["author"] = input["author"];
	}
	if (isPlainObject(input["metadata"])) {
		extras["metadata"] = input["metadata"];
	}
	if (isPlainObject(input["typography"])) {
		extras["typography"] = input["typography"];
	}
	if (isPlainObject(input["callouts"])) {
		extras["callouts"] = input["callouts"];
	}
	if (isPlainObject(input["accessibility"])) {
		extras["accessibility"] = input["accessibility"];
		issues.push(
			issue(
				"PALETTE_ACCESSIBILITY_METADATA",
				"warning",
				"accessibility",
				"accessibility retained as metadata; not mapped to CSS in this stage",
				"report-only",
			),
		);
	}
	if (isPlainObject(input["paletteEffects"])) {
		extras["paletteEffects"] = input["paletteEffects"];
		issues.push(
			issue(
				"PALETTE_EFFECTS_METADATA",
				"warning",
				"paletteEffects",
				"paletteEffects retained as metadata; not mapped to CSS in this stage",
				"report-only",
			),
		);
	}
	for (const key of [
		"surfaces",
		"borders",
		"spacing",
		"structural",
		"code",
		"mermaid",
	] as const) {
		if (isPlainObject(input[key])) {
			extras[key] = input[key];
		}
	}
	Object.assign(value, extras);

	return { ok: true, value, issues };
}
