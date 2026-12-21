// Ask the operator for consent on behalf of a script running in this session.
//
// A script connects to the session's socket, sends one JSON request, and blocks until the operator
// answers the dialog. The decision returns to the script, never to the model; the transcript shows
// a display-only row with the answer. No tool is registered, so the model cannot see or invoke
// this extension.
//
// The socket path and the request line are the ones pi-ipc-consent publishes, so a script written
// against that extension talks to this one unchanged. omp injects the same PI_SESSION_ID.
import { basename } from "node:path";

import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import type { BlockedStatus } from "@oh-my-pi/pi-coding-agent/utils/run-status";
import type { Server } from "node:net";
import { createConsentDialog } from "./dialog.ts";
import { CONSENT_MESSAGE_TYPE, consentSummary, createConsentMessageView, type ConsentRecord } from "./message.ts";
import { closeConsentServer, CONSENT_TIMEOUT_MS, openConsentServer, type ConsentRequest } from "./socket.ts";

export default function ompIpcConsent(pi: ExtensionAPI): void {
	pi.registerMessageRenderer<ConsentRecord>(CONSENT_MESSAGE_TYPE, (message, _options, theme) =>
		createConsentMessageView(
			message.details,
			typeof message.content === "string" ? message.content : "",
			theme,
		),
	);

	let server: Server | undefined;
	let sessionId: string | undefined;

	const stop = () => {
		if (sessionId) closeConsentServer(server, sessionId);
		server = undefined;
		sessionId = undefined;
	};

	const listen = (_event: unknown, ctx: ExtensionContext) => {
		stop();
		sessionId = ctx.sessionManager.getSessionId();
		server = openConsentServer(sessionId, (request) => decide(pi, ctx, request));
	};

	// /new, /resume and a session switch drop the session this socket belongs to.
	pi.on("session_start", listen);
	pi.on("session_switch", listen);
	pi.on("session_shutdown", stop);
}

async function decide(pi: ExtensionAPI, ctx: ExtensionContext, request: ConsentRequest): Promise<string | null> {
	if (ctx.mode !== "tui") return null;

	const release = await holdBlocked(request.title);
	let selected: string | undefined;
	try {
		const where = basename(ctx.cwd) || ctx.cwd;
		selected = await ctx.ui.custom<string | undefined>((ui, theme, keybindings, done) =>
			createConsentDialog({
				ui,
				theme,
				keybindings,
				done,
				context: `${where} \u00b7 ${request.sessionId.slice(0, 8)}`,
				title: request.title,
				message: request.message,
				options: request.options,
				timeoutMs: CONSENT_TIMEOUT_MS,
			}),
		);
	} finally {
		release();
	}
	announce(pi, ctx, request, selected ?? null);
	return selected ?? null;
}

/** Print the operator's answer as one transcript row; display only, never sent to the model. */
function announce(pi: ExtensionAPI, ctx: ExtensionContext, request: ConsentRequest, selected: string | null): void {
	const record: ConsentRecord = {
		requestId: request.requestId,
		sessionId: request.sessionId,
		cwd: ctx.cwd,
		title: request.title,
		message: request.message,
		options: request.options,
		payloadHash: request.payloadHash,
		selected,
	};
	pi.sendMessage({
		customType: CONSENT_MESSAGE_TYPE,
		content: consentSummary(record),
		details: record,
		display: true,
		excludeFromContext: true,
	});
}

/**
 * Hold the OSC 7501 `blocked` record while the panel waits. omp's own dialogs hold it in
 * `#presentDialog`, but `ctx.ui.custom` does not (can1357/oh-my-pi#15107), so the panel asks the
 * host's own run-status module: the hold composes with the flow status, and releasing it restores
 * whatever the run is doing then. Internal path; a host without it keeps `working`.
 */
async function holdBlocked(msg: string): Promise<() => void> {
	try {
		// Dynamic on purpose: this host-internal module is absent on other harnesses, and a static import
		// would take the whole extension down there instead of just skipping the blocked record.
		const { holdBlockedStatus } = await import("@oh-my-pi/pi-coding-agent/utils/run-status");
		const status: BlockedStatus = { state: "blocked", kind: "permission", msg };
		return holdBlockedStatus(status);
	} catch {
		return () => {};
	}
}

