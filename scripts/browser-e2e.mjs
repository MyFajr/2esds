import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const browserEntry = join(projectRoot, "tests/browser/e2e-entry.ts");
const stylesheetPath = join(projectRoot, "styles.css");
const evidenceDir = join(projectRoot, "artifacts", "browser-e2e");
const tempDir = await mkdtemp(join(tmpdir(), "2esds-browser-e2e-"));
const profileDir = join(tempDir, "chrome-profile");
const bundlePath = join(tempDir, "browser-e2e.js");
const html = [
	"<!doctype html>",
	'<html lang="ru"><head>',
	'<meta charset="utf-8">',
	'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
	"<title>2ESDS Chromium Browser E2E</title>",
	'<link rel="stylesheet" href="/styles.css">',
	"</head><body>",
	'<div id="root"></div>',
	'<pre id="browser-e2e-result">{"status":"running"}</pre>',
	'<script src="/browser-e2e.js"></script>',
	"</body></html>",
].join("\n");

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

async function waitForFile(path, timeoutMs = 30000, child = null, getOutput = () => "") {
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		if (child && (child.exitCode !== null || child.signalCode !== null)) {
			throw new Error(
				"Chromium exited before exposing DevTools (code=" +
					child.exitCode +
					", signal=" +
					child.signalCode +
					"). Browser output: " +
					getOutput(),
			);
		}
		try {
			const content = await readFile(path, "utf8");
			if (content.trim()) return content.trim();
		} catch {
			// Chrome creates DevToolsActivePort after the debugging endpoint starts.
		}
		await new Promise((resolveWait) => setTimeout(resolveWait, 50));
	}
	throw new Error(
		"Timed out waiting for Chromium DevTools endpoint file: " +
			path +
			". Browser output: " +
			getOutput(),
	);
}

class DevToolsClient {
	constructor(url) {
		this.socket = new WebSocket(url);
		this.nextId = 0;
		this.pending = new Map();
		this.events = [];
		this.opened = new Promise((resolveOpen, rejectOpen) => {
			this.socket.addEventListener("open", resolveOpen, { once: true });
			this.socket.addEventListener(
				"error",
				() => rejectOpen(new Error("Chromium DevTools WebSocket failed")),
				{ once: true },
			);
		});
		this.socket.addEventListener("message", (event) => {
			const message = JSON.parse(String(event.data));
			if (message.id !== undefined) {
				const pending = this.pending.get(message.id);
				if (!pending) return;
				this.pending.delete(message.id);
				if (message.error) pending.reject(new Error(message.error.message));
				else pending.resolve(message.result ?? {});
				return;
			}
			if (message.method === "Runtime.exceptionThrown") {
				this.events.push({
					type: "exception",
					text: message.params.exceptionDetails?.text ?? "Runtime exception",
					description: message.params.exceptionDetails?.exception?.description ?? "",
				});
			} else if (
				message.method === "Runtime.consoleAPICalled" &&
				message.params.type === "error"
			) {
				this.events.push({
					type: "console.error",
					text: message.params.args
						?.map((arg) => arg.value ?? arg.description ?? "")
						.join(" "),
				});
			}
		});
	}
	async command(method, params = {}) {
		await this.opened;
		const id = ++this.nextId;
		return new Promise((resolveCommand, rejectCommand) => {
			this.pending.set(id, { resolve: resolveCommand, reject: rejectCommand });
			this.socket.send(JSON.stringify({ id, method, params }));
		});
	}
	async evaluate(expression) {
		const response = await this.command("Runtime.evaluate", {
			expression,
			returnByValue: true,
			awaitPromise: true,
		});
		if (response.exceptionDetails) {
			throw new Error(
				response.exceptionDetails.exception?.description ?? "Chromium evaluation failed",
			);
		}
		return response.result?.value;
	}
	close() {
		this.socket.close();
	}
}

async function dispatchKey(client, key, keyCode, modifiers = 0, textValue = "") {
	const params = {
		key,
		code: key,
		windowsVirtualKeyCode: keyCode,
		nativeVirtualKeyCode: keyCode,
		modifiers,
	};
	if (textValue) {
		params.text = textValue;
		params.unmodifiedText = textValue;
	}
	await client.command("Input.dispatchKeyEvent", { type: "keyDown", ...params });
	await client.command("Input.dispatchKeyEvent", {
		type: "keyUp",
		key,
		code: key,
		windowsVirtualKeyCode: keyCode,
		nativeVirtualKeyCode: keyCode,
		modifiers,
	});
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

let browser;
let devTools;
let browserOutput = "";
const appendBrowserOutput = (chunk) => {
	browserOutput = (browserOutput + String(chunk)).slice(-12000);
};
let serverStarted = false;
let result = null;
let desktopEvidence = { status: "not-started", viewports: [], keyboard: {} };

try {
	await mkdir(evidenceDir, { recursive: true });
	await new Promise((resolveListen, rejectListen) => {
		server.once("error", rejectListen);
		server.listen(0, "127.0.0.1", resolveListen);
	});
	serverStarted = true;
	const address = server.address();
	if (!address || typeof address === "string")
		throw new Error("Could not bind browser E2E HTTP server");
	const pageUrl = "http://127.0.0.1:" + address.port + "/";

	browser = spawn(
		findChrome(),
		[
			"--headless=new",
			"--no-sandbox",
			"--disable-gpu",
			"--disable-dev-shm-usage",
			"--disable-background-networking",
			"--disable-extensions",
			"--no-first-run",
			"--no-default-browser-check",
			"--remote-debugging-address=127.0.0.1",
			"--remote-debugging-port=0",
			"--user-data-dir=" + profileDir,
			"--window-size=390,844",
			"about:blank",
		],
		{ stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" },
	);
	browser.stdout?.on("data", appendBrowserOutput);
	browser.stderr?.on("data", appendBrowserOutput);

	const activePort = await waitForFile(
		join(profileDir, "DevToolsActivePort"),
		30000,
		browser,
		() => browserOutput,
	);
	const port = Number(activePort.split("\n")[0]);
	if (!Number.isInteger(port) || port <= 0)
		throw new Error("Invalid Chromium DevTools port file: " + activePort);
	const targetResponse = await fetch("http://127.0.0.1:" + port + "/json/list");
	if (!targetResponse.ok)
		throw new Error("Chromium target listing failed: HTTP " + targetResponse.status);
	const targets = await targetResponse.json();
	const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
	if (!page) throw new Error("Chromium did not expose a page target");

	devTools = new DevToolsClient(page.webSocketDebuggerUrl);
	await devTools.opened;
	await devTools.command("Page.enable");
	await devTools.command("Runtime.enable");
	await devTools.command("Emulation.setDeviceMetricsOverride", {
		width: 390,
		height: 844,
		deviceScaleFactor: 1,
		mobile: true,
	});
	await devTools.command("Page.navigate", { url: pageUrl });

	const started = Date.now();
	let lastSnapshot = null;
	while (Date.now() - started < 25000) {
		lastSnapshot = await devTools.evaluate(
			"JSON.stringify({result:document.querySelector('#browser-e2e-result')?.textContent ?? null,title:document.title,body:document.body?.innerText?.slice(0,2500) ?? '',href:location.href,readyState:document.readyState})",
		);
		let snapshot;
		try {
			snapshot = JSON.parse(lastSnapshot ?? "null");
		} catch {
			snapshot = null;
		}
		if (snapshot?.result && snapshot.result !== '{"status":"running"}') {
			result = JSON.parse(snapshot.result);
			break;
		}
		if (browser.exitCode !== null || browser.signalCode !== null) {
			throw new Error(
				"Chromium exited early (code=" +
					browser.exitCode +
					", signal=" +
					browser.signalCode +
					"); snapshot=" +
					lastSnapshot,
			);
		}
		await new Promise((resolveWait) => setTimeout(resolveWait, 100));
	}
	if (!result) {
		const diagnostics = await devTools.evaluate(
			"JSON.stringify({title:document.title,href:location.href,body:document.body?.innerHTML?.slice(0,6000) ?? '',readyState:document.readyState})",
		);
		throw new Error(
			"Timed out waiting for browser E2E result. Snapshot=" +
				lastSnapshot +
				"; diagnostics=" +
				diagnostics,
		);
	}

	const screenshot = await devTools.command("Page.captureScreenshot", {
		format: "png",
		captureBeyondViewport: true,
		fromSurface: true,
	});
	await writeFile(join(evidenceDir, "browser-e2e.png"), Buffer.from(screenshot.data, "base64"));
	if (result.status !== "passed") {
		throw new Error(
			"Chromium browser UI E2E failed: " +
				JSON.stringify(
					{ ...result, desktopEvidence, devToolsEvents: devTools.events },
					null,
					2,
				),
		);
	}
	// Exercise the production renderer at desktop/tablet sizes after the mobile journey.
	desktopEvidence = { status: "running", viewports: [], keyboard: {} };
	const desktopViewports = [
		{ label: "tablet-portrait", width: 768, height: 1024 },
		{ label: "desktop-compact", width: 1024, height: 768 },
		{ label: "desktop-wide", width: 1440, height: 900 },
	];
	for (const viewport of desktopViewports) {
		await devTools.command("Emulation.setDeviceMetricsOverride", {
			width: viewport.width,
			height: viewport.height,
			deviceScaleFactor: 1,
			mobile: false,
		});
		const metrics = await devTools.evaluate(
			`(() => {
					const root = document.querySelector('[data-esds-ui="true"]');
					const nav = root?.querySelector('.esds-bottom-nav');
					const navRect = nav?.getBoundingClientRect();
					const buttons = Array.from(nav?.querySelectorAll('button') ?? []);
					const rects = buttons.map((button) => button.getBoundingClientRect());
					return {
						viewportWidth: window.innerWidth,
						viewportHeight: window.innerHeight,
						rootWidth: root?.clientWidth ?? 0,
						rootScrollWidth: root?.scrollWidth ?? 0,
						navWidth: nav?.clientWidth ?? 0,
						navScrollWidth: nav?.scrollWidth ?? 0,
						navBottom: navRect?.bottom ?? 0,
						buttonCount: buttons.length,
						minButtonHeight: rects.length ? Math.min(...rects.map((rect) => rect.height)) : 0,
						buttonsInsideNav: Boolean(navRect) && rects.every((rect) =>
							rect.width > 0 && rect.height > 0 && rect.left >= navRect.left - 1 && rect.right <= navRect.right + 1),
					};
				})()`,
		);
		const passed =
			metrics.viewportWidth === viewport.width &&
			metrics.viewportHeight === viewport.height &&
			metrics.rootWidth > 0 &&
			metrics.navWidth > 0 &&
			metrics.buttonCount === 5 &&
			metrics.rootScrollWidth <= metrics.rootWidth + 1 &&
			metrics.navScrollWidth <= metrics.navWidth + 1 &&
			metrics.minButtonHeight >= 44 &&
			metrics.navBottom <= viewport.height + 2 &&
			metrics.buttonsInsideNav;
		const evidence = { ...viewport, passed, metrics };
		desktopEvidence.viewports.push(evidence);
		if (!passed) {
			throw new Error("Desktop viewport contract failed: " + JSON.stringify(evidence));
		}
		const viewportScreenshot = await devTools.command("Page.captureScreenshot", {
			format: "png",
			captureBeyondViewport: true,
			fromSurface: true,
		});
		await writeFile(
			join(evidenceDir, "browser-e2e-" + viewport.label + ".png"),
			Buffer.from(viewportScreenshot.data, "base64"),
		);
	}

	const paletteReset = await devTools.evaluate(
		`(() => {
				const palette = document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="palettes"]');
				if (!palette) return false;
				palette.click();
				return true;
			})()`,
	);
	if (!paletteReset) throw new Error("Cannot reset the keyboard scenario to the Palette tab");
	let paletteActive = false;
	const paletteResetStarted = Date.now();
	while (Date.now() - paletteResetStarted < 2000) {
		paletteActive = await devTools.evaluate(
			`document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="palettes"]')?.getAttribute('aria-current') === 'page'`,
		);
		if (paletteActive) break;
		await new Promise((resolveWait) => setTimeout(resolveWait, 50));
	}
	if (!paletteActive)
		throw new Error("Could not establish the Palette tab as the keyboard-test starting state");
	const firstFocused = await devTools.evaluate(
		`(() => {
				const first = document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="palettes"]');
				if (!first) throw new Error("Palette navigation control is missing");
				first.focus();
				return document.activeElement === first;
			})()`,
	);
	if (!firstFocused) throw new Error("Palette navigation control did not accept focus");
	await dispatchKey(devTools, "Tab", 9);
	const tabForward = await devTools.evaluate(
		`(() => {
				const expected = document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="backgrounds"]');
				const active = document.activeElement;
				return {
					backgroundsFocused: active === expected,
					focusVisible: active instanceof HTMLElement && active.matches(':focus-visible'),
					outlineWidth: active instanceof HTMLElement ? getComputedStyle(active).outlineWidth : "0px",
				};
			})()`,
	);
	if (!tabForward.backgroundsFocused || !tabForward.focusVisible) {
		throw new Error(
			"Keyboard Tab did not move focus with a visible focus ring: " +
				JSON.stringify(tabForward),
		);
	}
	await dispatchKey(devTools, "Tab", 9, 8);
	const tabBackward = await devTools.evaluate(
		`document.activeElement === document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="palettes"]')`,
	);
	if (!tabBackward)
		throw new Error("Shift+Tab did not return focus to the Palette navigation control");
	await dispatchKey(devTools, "Tab", 9);
	await dispatchKey(devTools, "Enter", 13, 0, String.fromCharCode(13));
	let activatedBackgrounds = false;
	const keyboardStarted = Date.now();
	while (Date.now() - keyboardStarted < 2000) {
		activatedBackgrounds = await devTools.evaluate(
			`document.querySelector('.esds-bottom-nav-item[data-esds-nav-tab="backgrounds"]')?.getAttribute('aria-current') === 'page'`,
		);
		if (activatedBackgrounds) break;
		await new Promise((resolveWait) => setTimeout(resolveWait, 50));
	}
	if (!activatedBackgrounds)
		throw new Error("Enter did not activate the Backgrounds navigation control");
	desktopEvidence.keyboard = {
		tabReachedBackgrounds: tabForward.backgroundsFocused,
		focusVisible: tabForward.focusVisible,
		outlineWidth: tabForward.outlineWidth,
		shiftTabReturnedToPalettes: tabBackward,
		enterActivatedBackgrounds: activatedBackgrounds,
	};
	desktopEvidence.status = "passed";
	result.checks.desktopViewportPasses = desktopEvidence.viewports.length;
	result.checks.desktopKeyboardNavigation = true;
	await writeFile(
		join(evidenceDir, "browser-e2e-result.json"),
		JSON.stringify({ ...result, desktopEvidence, devToolsEvents: devTools.events }, null, 2) +
			"\n",
	);

	process.stdout.write(
		"Chromium browser UI E2E PASS\n" +
			JSON.stringify(result.checks, null, 2) +
			"\nEvidence: artifacts/browser-e2e/\n",
	);
} catch (error) {
	await mkdir(evidenceDir, { recursive: true });
	const diagnostic = {
		status: "failed",
		error: error instanceof Error ? (error.stack ?? error.message) : String(error),
		browserOutput,
		desktopEvidence,
		devToolsEvents: devTools?.events ?? [],
	};
	await writeFile(
		join(evidenceDir, "browser-e2e-result.json"),
		JSON.stringify(diagnostic, null, 2) + "\n",
	);
	throw error;
} finally {
	devTools?.close();
	if (browser?.pid) {
		const processTarget = process.platform === "win32" ? browser.pid : -browser.pid;
		try {
			process.kill(processTarget, "SIGTERM");
		} catch {
			// The browser process group may already have exited.
		}
		if (browser.exitCode === null && browser.signalCode === null) {
			await new Promise((resolveStop) => {
				const timer = setTimeout(resolveStop, 1500);
				browser.once("exit", () => {
					clearTimeout(timer);
					resolveStop();
				});
			});
		}
		try {
			process.kill(processTarget, "SIGKILL");
		} catch {
			// The process group is already gone after graceful shutdown.
		}
		await new Promise((resolveStop) => setTimeout(resolveStop, 250));
	}
	if (serverStarted) await new Promise((resolveClose) => server.close(resolveClose));
	await rm(tempDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
}
