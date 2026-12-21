/**
 * Renders one mermaid source to a PNG with the local mermaid-cli (`mmdc`).
 *
 * Images are cached by the hash of the source and the render options, so a
 * redraw of the same reply reuses the file instead of spawning Chromium again.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** mmdc flags; changing them changes {@link RENDER_OPTIONS} so old images are not reused. */
const RENDER_OPTIONS = "mmdc:white:s2";
const RENDER_ARGS = ["-b", "white", "-s", "2", "-q"];
const TIMEOUT_MS = 60_000;

/** Where rendered PNGs live: `$XDG_CACHE_HOME/omp-mermaid-image` or `~/.cache/omp-mermaid-image`. */
export function cacheDir(): string {
	const base = process.env.XDG_CACHE_HOME?.trim() || join(homedir(), ".cache");
	return join(base, "omp-mermaid-image");
}

/** Content key for one mermaid source. */
export function cacheKey(source: string): string {
	return createHash("sha256").update(RENDER_OPTIONS).update("\0").update(source).digest("hex");
}

/** The cached PNG for `key`; the file may not exist yet. */
export function imagePath(key: string): string {
	return join(cacheDir(), `${key}.png`);
}

/** Convert `source` and move the PNG into its cache path; resolves with that path. */
export async function renderMermaid(source: string, key: string): Promise<string> {
	const finalPath = imagePath(key);
	await mkdir(cacheDir(), { recursive: true });
	// A unique temp name per attempt: a killed mmdc must never leave a half-written PNG in the cache.
	const tempPath = join(cacheDir(), `.${key}.${process.pid}.${Date.now()}.png`);
	try {
		await runMmdc(source, tempPath);
		await rename(tempPath, finalPath);
		return finalPath;
	} catch (error) {
		await rm(tempPath, { force: true });
		throw error;
	}
}

function runMmdc(source: string, output: string): Promise<void> {
	const bin = process.env.OMP_MERMAID_IMAGE_MMDC?.trim() || "mmdc";
	const { promise, resolve, reject } = Promise.withResolvers<void>();
	const child = spawn(bin, ["-i", "-", "-o", output, ...RENDER_ARGS], { stdio: ["pipe", "ignore", "pipe"] });
	let stderr = "";
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		child.kill("SIGKILL");
	}, TIMEOUT_MS);
	child.stderr.setEncoding("utf8");
	child.stderr.on("data", (chunk: string) => {
		stderr += chunk;
	});
	child.on("error", (error: NodeJS.ErrnoException) => {
		clearTimeout(timer);
		reject(
			error.code === "ENOENT"
				? new Error(`mmdc not found (${bin}); install @mermaid-js/mermaid-cli or set OMP_MERMAID_IMAGE_MMDC`)
				: error,
		);
	});
	child.on("close", (code, signal) => {
		clearTimeout(timer);
		if (timedOut) {
			reject(new Error(`mmdc timed out after ${TIMEOUT_MS / 1000}s`));
			return;
		}
		if (code === 0) {
			resolve();
			return;
		}
		const detail = stderr.trim().split("\n")[0];
		reject(new Error(`mmdc exited with ${code ?? signal}${detail ? `: ${detail}` : ""}`));
	});
	// mmdc may exit on a parse error before reading all of stdin; `close` reports the failure.
	child.stdin.on("error", () => {});
	child.stdin.end(source);
	return promise;
}
