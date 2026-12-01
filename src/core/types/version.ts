/**
 * Semantic version string used across the project.
 * Kept in core so pure logic can depend on it without Obsidian.
 */
export type SemanticVersion = `${number}.${number}.${number}`;

/**
 * Returns true when the given string matches a simple x.y.z pattern.
 */
export function isSemanticVersion(value: string): value is SemanticVersion {
	return /^\d+\.\d+\.\d+$/.test(value);
}
