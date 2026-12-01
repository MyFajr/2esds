import js from "@eslint/js";
import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";

export default tseslint.config(
	{
		ignores: ["main.js", "node_modules/", "coverage/", "dist/"],
	},
	js.configs.recommended,
	...tseslint.configs.recommendedTypeChecked,
	{
		// Type-aware linting needs type information for every linted file.
		// Project files use the tsconfig project; root .mjs configs get a default project.
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: ["esbuild.config.mjs", "eslint.config.mjs"],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		files: ["**/*.ts"],
		languageOptions: {
			globals: {
				...globals.browser,
			},
		},
		plugins: {
			obsidianmd,
		},
		// eslint-plugin-obsidianmd does not publish precise types for its
		// recommended rules, so the object below is untyped by that plugin's
		// public surface. The suppression is limited to this single assignment.
		// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
		rules: {
			...obsidianmd.configs.recommended.rules,
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			"@typescript-eslint/explicit-function-return-type": "off",
			"@typescript-eslint/no-explicit-any": "error",
		},
	},
);
