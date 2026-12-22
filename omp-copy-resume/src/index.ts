// Copy the resume command to the clipboard when an interactive omp session exits.
//
// omp prints `Resume this session with` / `omp [--profile <name>] --resume <id>`
// after it hands the terminal back. This extension copies the same command
// during `session_shutdown` in interactive mode only, for the main agent's
// session once it is on disk. Ephemeral runs, sessions that never wrote a turn,
// non-interactive modes and subagent sessions leave the clipboard untouched.
import { existsSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext, SessionManager } from "@oh-my-pi/pi-coding-agent";
import { copyToClipboard } from "@oh-my-pi/pi-coding-agent/utils/clipboard";
import { resumeCommand } from "@oh-my-pi/pi-coding-agent/utils/resume-command";

const COPIED_NOTICE = "\x1b[2mResume command copied to clipboard\x1b[0m\n";

/**
 * omp's own exit hint gates on this. The method lives on the full
 * SessionManager but is omitted from the read-only context type.
 */
function isSessionOnDisk(sessionManager: ExtensionContext["sessionManager"]): boolean {
	const manager = sessionManager as SessionManager;
	return typeof manager.isSessionOnDisk === "function"
		? manager.isSessionOnDisk()
		: existsSync(manager.getSessionFile() ?? "");
}

export default function ompCopyResume(pi: ExtensionAPI): void {
	pi.on("session_shutdown", async (_event, ctx: ExtensionContext) => {
		if (ctx.mode !== "tui" || ctx.agent.kind !== "main") {
			return;
		}
		const sessionManager = ctx.sessionManager;
		const sessionId = sessionManager.getSessionId();
		if (!sessionId || !sessionManager.getSessionFile() || !isSessionOnDisk(sessionManager)) {
			return;
		}
		await copyToClipboard(resumeCommand(sessionId));
		// Written before omp hands the terminal back: in fullscreen mode the
		// final screen restore may drop it, and /restart spawns the new process
		// only after this handler returns, so it cannot leak into the new TUI.
		process.stderr.write(COPIED_NOTICE);
	});
}
