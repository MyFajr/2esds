import obsidianmd from "eslint-plugin-obsidianmd";

export default [
	{
		ignores: ["main.js", "node_modules/", "coverage/", "dist/"],
	},
	// configs.recommended is a flat-config array that already includes ESLint core,
	// typescript-eslint type-checked rules and every obsidianmd rule, each entry
	// scoped to the file types it was written for (TS sources, JSON files, ...).
	// Spread it unchanged: re-targeting `files` would also re-target its
	// language/parser entries onto plugin source files, whose parsers cannot
	// parse TypeScript ("Unexpected character" parse errors).
	...obsidianmd.configs.recommended,
	{
		// Build scripts and tooling configs run in Node, not in the Obsidian
		// renderer, so the plugin's mobile-safety rules do not apply there.
		files: ["esbuild.config.mjs", "eslint.config.mjs", "prettier.config.mjs", "scripts/**/*.mjs"],
		rules: Object.fromEntries(
			[
				...Object.keys(obsidianmd.ruleConfigs?.recommended ?? {}),
				...Object.keys(obsidianmd.ruleConfigs?.recommendedTypeChecked ?? {}),
			].map((rule) => [rule, "off"]),
		),
	},
	{
		// Type-aware linting needs type information for every linted file.
		// Plugin sources use the tsconfig project; root .mjs tooling files are
		// not part of it, so give them a default project instead.
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: [
						"esbuild.config.mjs",
						"eslint.config.mjs",
						"prettier.config.mjs",
						"scripts/**/*.mjs",
					],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		files: ["**/*.ts"],
		rules: {
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			"@typescript-eslint/no-explicit-any": "error",
		},
	},
];
