import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const browserEntry = join(projectRoot, "tests/browser/e2e-entry.ts");
const stylesheetPath = join(projectRoot, "styles.css");
const tempDir = await mkdtemp(join(tmpdir(), "2esds-browser-e2e-"));
const bundlePath = join(tempDir, "browser-e2e.js");
const html = `<!doctype html>
<html lang="ru">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
	<title>2ESDS Chromium Browser E2E</title>
	<link rel="stylesheet" href="/styles.css">
</head>
<body>
	<div id="root"></div>
	<pre id="browser-e2e-result">{"status":"running"}</pre>
	<script src="/browser-e2e.js"></script>
</body>
</html>`;

function findChrome() {
	const candidates = [
		process.env.CHROME_BIN,
		"google-chrome",
		"chromium",
		"chromium-browser",
		"chrome",
	].filter((value) => Boolean(value));
	for (const candidate of candidates) {
		const version = spawnSync(candidate, ["--version"], { encoding: "utf8" });
		if (version.status === 0) return candidate;
	}
	throw new Error("Chromium/Chrome is not installed. Set CHROME_BIN to the browser executable.");
}

await build({
	entryPoints: [browserEntry],
	bundle: true,
	format: "iife",
	platform: "browser",
	target: ["chrome120"],
	outfile: bundlePath,
});

const css = await readFile(stylesheetPath);
const bundle = await readFile(bundlePath);
const server = createServer((request, response) => {
	const pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
	if (pathname === "/") {
		response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
		response.end(html);
		return;
	}
	if (pathname === "/styles.css") {
		response.writeHead(200, { "content-type": "text/css; charset=utf-8" });
		response.end(css);
		return;
	}
	if (pathname === "/browser-e2e.js") {
		response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
		response.end(bundle);
		return;
	}
	response.writeHead(404);
	response.end("Not found");
});

try {
	await new Promise((resolveListen, rejectListen) => {
		server.once("error", rejectListen);
		server.listen(0, "127.0.0.1", resolveListen);
	});
	const address = server.address();
	if (!address || typeof address === "string")
		throw new Error("Could not bind browser E2E HTTP server");
	const url = `http://127.0.0.1:${address.port}/`;
	const browser = spawnSync(
		findChrome(),
		[
			"--headless=new",
			"--no-sandbox",
			"--disable-gpu",
			"--disable-dev-shm-usage",
			"--disable-background-networking",
			"--no-first-run",
			"--no-default-browser-check",
			"--hide-scrollbars",
			"--window-size=390,844",
			"--virtual-time-budget=10000",
			"--timeout=15000",
			"--dump-dom",
			url,
		],
		{ encoding: "utf8", timeout: 60000, maxBuffer: 12 * 1024 * 1024 },
	);
	if (browser.error) {
		throw new Error(
			`Chromium process failed: ${browser.error.message}\\nstdout:\\n${browser.stdout ?? ""}\\nstderr:\\n${browser.stderr ?? ""}`,
		);
	}
	if (browser.status !== 0) {
		throw new Error(
			`Chromium exited with status ${browser.status}:\n${browser.stderr.slice(-5000)}`,
		);
	}
	const match = browser.stdout.match(/<pre id="browser-e2e-result">([\s\S]*?)<\/pre>/);
	if (!match) {
		throw new Error(
			`Browser E2E result was not written. DOM tail:\n${browser.stdout.slice(-6000)}`,
		);
	}
	const result = JSON.parse(match[1]);
	if (result.status !== "passed") {
		throw new Error(`Chromium browser UI E2E failed:\n${JSON.stringify(result, null, 2)}`);
	}
	process.stdout.write(
		`Chromium browser UI E2E PASS\n${JSON.stringify(result.checks, null, 2)}\n`,
	);
} finally {
	await new Promise((resolveClose) => server.close(resolveClose));
	await rm(tempDir, { recursive: true, force: true });
}
