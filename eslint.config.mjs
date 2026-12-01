import obsidianmd from "eslint-plugin-obsidianmd";

export default [
	{
		// Build output and Node build/tooling scripts are not plugin code and are
		// not linted (same layout as the official sample plugin).
		ignores: [
			"main.js",
			"node_modules/",
			"coverage/",
			"dist/",
			"esbuild.config.mjs",
			"eslint.config.mjs",
			"prettier.config.mjs",
			"scripts/",
		],
	},
	// configs.recommended is a flat-config array that already includes ESLint core,
	// typescript-eslint type-checked rules and every obsidianmd rule, each entry
	// scoped to the file types it was written for (TS sources, JSON files, ...).
	// Spread it unchanged: re-targeting `files` would also re-target its
	// language/parser entries onto plugin source files, whose parsers cannot
	// parse TypeScript ("Unexpected character" parse errors).
	...obsidianmd.configs.recommended,
	{
		// Type-aware linting needs type information for every linted file.
		// Every remaining linted TS file (src, vitest.config.ts) is in tsconfig.json.
		languageOptions: {
			parserOptions: {
				projectService: true,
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
