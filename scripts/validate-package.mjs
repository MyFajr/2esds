#!/usr/bin/env node
import { readFileSync, existsSync, statSync } from "node:fs";

const required = ["main.js", "manifest.json", "styles.css", "versions.json"];
let failed = false;

for (const f of required) {
	if (!existsSync(f)) {
		console.error(`MISSING: ${f}`);
		failed = true;
		continue;
	}
	const st = statSync(f);
	if (st.size === 0) {
		console.error(`EMPTY: ${f}`);
		failed = true;
	}
}

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const versions = JSON.parse(readFileSync("versions.json", "utf8"));

if (manifest.id !== "2esds") {
	console.error(`Bad id: ${manifest.id}`);
	failed = true;
}
if (manifest.version !== pkg.version) {
	console.error(`Version mismatch manifest=${manifest.version} package=${pkg.version}`);
	failed = true;
}
if (!versions[manifest.version]) {
	console.error(`versions.json missing entry for ${manifest.version}`);
	failed = true;
}
if (versions[manifest.version] !== manifest.minAppVersion) {
	console.error(
		`minAppVersion mismatch: versions.json=${versions[manifest.version]} manifest=${manifest.minAppVersion}`,
	);
	failed = true;
}
if (manifest.isDesktopOnly !== false) {
	console.error("isDesktopOnly must be false for Android path");
	failed = true;
}

if (failed) {
	process.exit(1);
}
console.log(`Package OK: ${manifest.id}@${manifest.version} (minApp ${manifest.minAppVersion})`);
console.log(`  main.js: ${(statSync("main.js").size / 1024).toFixed(1)} KiB`);
console.log(`  styles.css: ${(statSync("styles.css").size / 1024).toFixed(1)} KiB`);
