// Draw mermaid fences in assistant replies as images rendered by the local
// mermaid-cli (`mmdc`) instead of the built-in ASCII renderer.
//
// The assistant text renderer is synchronous and runs on every streaming
// update, so a final block is left as written while mmdc runs in the
// background; once the PNG is in the cache, `ctx.ui.rerenderMessage` redraws
// the reply and the fence is replaced with an `<img>` embed plus a link that
// opens the cached PNG in the system image viewer. The session, exports and
// model context keep the mermaid source.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { cacheKey, imagePath, renderMermaid } from "./convert.ts";
import { rewriteMermaidFences } from "./fences.ts";

const LINK_SCHEME = "mermaid-image";
const OPEN_LINK = new RegExp(`^${LINK_SCHEME}:open/([0-9a-f]{64})$`);

/** Conversions that run at once; each mmdc spawns its own browser. */
const MAX_CONCURRENT = 2;

export default function ompMermaidImage(pi: ExtensionAPI): void {
	pi.registerLinkScheme(LINK_SCHEME);
	pi.on("link_activate", async (event, eventCtx) => {
		const match = OPEN_LINK.exec(event.url);
		if (!match) {
			eventCtx.ui.notify("mermaid image: unknown link", "warning");
			return;
		}
		const file = imagePath(match[1]!);
		if (!existsSync(file)) {
			eventCtx.ui.notify("mermaid image: image is no longer in the cache", "warning");
			return;
		}
		try {
			await openInSystemViewer(file);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			eventCtx.ui.notify(`mermaid image: could not open the image: ${message}`, "warning");
		}
	});
	let ctx: ExtensionContext | undefined;
	/** Running conversions by cache key. */
	const inflight = new Map<string, Promise<void>>();
	/** Replies to redraw once a key is rendered: cache key -> message timestamp -> session context. */
	const waiters = new Map<string, Map<number, ExtensionContext>>();
	/** Keys whose conversion failed in this session; kept so redraws do not respawn mmdc in a loop. */
	const failed = new Map<string, string>();
	let active = 0;
	const queue: (() => void)[] = [];

	const run = (task: () => Promise<void>): void => {
		const start = (): void => {
			active++;
			void task().finally(() => {
				active--;
				queue.shift()?.();
			});
		};
		if (active < MAX_CONCURRENT) start();
		else queue.push(start);
	};

	const schedule = (key: string, source: string, timestamp: number, session: ExtensionContext): void => {
		let targets = waiters.get(key);
		if (!targets) waiters.set(key, (targets = new Map()));
		targets.set(timestamp, session);
		if (inflight.has(key)) return;
		const { promise: done, resolve } = Promise.withResolvers<void>();
		run(async () => {
			try {
				await renderMermaid(source, key);
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				failed.set(key, message);
				session.ui.notify(`mermaid image: ${message}`, "warning");
			} finally {
				resolve();
			}
		});
		inflight.set(key, done);
		void done.then(() => {
			inflight.delete(key);
			const redraws = waiters.get(key);
			waiters.delete(key);
			if (failed.has(key)) return;
			for (const [messageTimestamp, session] of redraws ?? []) {
				if (session === ctx) session.ui.rerenderMessage(messageTimestamp);
			}
		});
	};

	pi.registerAssistantTextRenderer(({ message, text, streaming }) => {
		const clickable = ctx?.ui.getLinkClicksAvailable() ?? false;
		return rewriteMermaidFences(text, (source) => {
			if (!source) return undefined;
			const key = cacheKey(source);
			const file = imagePath(key);
			if (!existsSync(file)) {
				if (!streaming && !failed.has(key) && ctx) schedule(key, source, message.timestamp, ctx);
				return undefined;
			}
			const image = `<img src="${escapeAttribute(file)}" alt="mermaid diagram">`;
			return clickable ? `${image}\n[Open in image viewer](${LINK_SCHEME}:open/${key})` : image;
		});
	});

	const attach = (_event: unknown, session: ExtensionContext): void => {
		ctx = session;
		failed.clear();
	};

	pi.on("session_start", attach);
	pi.on("session_switch", attach);
	pi.on("session_shutdown", () => {
		ctx = undefined;
	});
}

/** Quote-safe HTML attribute value; `parseEmbed` decodes these entities back. */
function escapeAttribute(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
}

/** Open `file` with the platform's default application for its type (Preview on macOS). */
function openInSystemViewer(file: string): Promise<void> {
	const command = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
	const args = process.platform === "win32" ? ["/c", "start", "", file] : [file];
	const { promise, resolve, reject } = Promise.withResolvers<void>();
	const child = spawn(command, args, { stdio: "ignore", detached: true });
	child.once("error", reject);
	child.once("spawn", () => {
		child.unref();
		resolve();
	});
	return promise;
}
