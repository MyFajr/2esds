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
	// configs.recommended is a flat-config array in eslint-plugin-obsidianmd,
	// not a rules record — spreading the array applies its rules for real.
	// Its mobile-safety rules target plugin runtime code, so scope it to src/.;
	...obsidianmd.configs.recommended.map((config) => ({
		...config,
		files: ["src/**/*.ts"],
	})),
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
		rules: {
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			"@typescript-eslint/explicit-function-return-type": "off",
			"@typescript-eslint/no-explicit-any": "error",
		},
	},
);
