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
		rules: {
			// eslint-plugin-obsidianmd ships its recommended rules without precise
			// types, so this single spread is untyped by the plugin public surface.
			// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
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
