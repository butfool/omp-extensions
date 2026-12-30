// One socket per session, at the path pi-ipc-consent binds, so a script written for that
// extension finds this one. The path comes from the session id, which the script already sees
// as PI_SESSION_ID.
import { chmodSync, mkdirSync, unlinkSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const DEFAULT_TIMEOUT_SECONDS = 120;
const MAX_REQUEST_BYTES = 64 * 1024;

export function socketPath(sessionId: string): string {
	return join(homedir(), ".cache", "pi-ipc-consent", `consent-${sessionId}.sock`);
}

export interface ConsentOption {
	label: string;
	description?: string;
}

export interface ConsentRequest {
	requestId: string;
	sessionId: string;
	/** The calling application's name, shown to the operator; the caller's own claim, not verified. */
	app: string;
	title: string;
	message: string;
	options: ConsentOption[];
	payloadHash: string;
	/** Seconds until the panel times out; omit for the default, `-1` for no limit. */
	timeoutSeconds?: number;
}

export interface ConsentReply {
	requestId: string;
	option: string | null;
	payloadHash: string;
}

export type Decide = (request: ConsentRequest) => Promise<string | null>;

function isOption(value: unknown): value is ConsentOption {
	const option = value as Partial<ConsentOption> | null;
	if (typeof option?.label !== "string" || option.label.trim() === "" || option.label.length > 60) return false;
	if (option.description !== undefined && (typeof option.description !== "string" || option.description.length > 200)) {
		return false;
	}
	return true;
}

function isRequest(value: unknown): value is ConsentRequest {
	const record = value as Partial<ConsentRequest> | null;
	if (typeof record?.requestId !== "string" || typeof record.sessionId !== "string") return false;
	if (typeof record.app !== "string" || record.app.trim() === "" || record.app.length > 60) return false;
	if (typeof record.title !== "string" || record.title.trim() === "" || record.title.length > 200) return false;
	if (typeof record.message !== "string" || record.message.length > 8000) return false;
	if (typeof record.payloadHash !== "string") return false;
	const timeout = record.timeoutSeconds;
	if (timeout !== undefined && (typeof timeout !== "number" || !Number.isInteger(timeout) || (timeout !== -1 && timeout < 1))) {
		return false;
	}
	if (!Array.isArray(record.options) || record.options.length < 2 || record.options.length > 8) return false;
	if (!record.options.every(isOption)) return false;
	const labels = record.options.map((option) => option.label);
	return new Set(labels).size === labels.length;
}

/** The panel's timeout in milliseconds, or `null` when the caller asked for no limit. */
export function consentTimeoutMs(timeoutSeconds: number | undefined): number | null {
	const seconds = timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS;
	return seconds === -1 ? null : seconds * 1000;
}

/** The request id a caller put on a line, even when the rest of the line is unusable. */
function requestIdOf(line: string): string {
	try {
		const parsed: unknown = JSON.parse(line);
		const id = (parsed as Partial<ConsentRequest> | null)?.requestId;
		return typeof id === "string" ? id : "";
	} catch {
		return "";
	}
}

interface Incoming {
	request: ConsentRequest | undefined;
	requestId: string;
}

function readRequest(socket: Socket): Promise<Incoming> {
	const { promise, resolve } = Promise.withResolvers<Incoming>();
	let buffer = "";
	let settled = false;
	const finish = (line: string | undefined) => {
		if (settled) return;
		settled = true;
		socket.off("data", onData);
		socket.off("end", onEnd);
		resolve({
			request: line === undefined ? undefined : parseRequest(line),
			requestId: line === undefined ? "" : requestIdOf(line),
		});
	};
	const onData = (chunk: Buffer) => {
		buffer += chunk.toString("utf8");
		const newline = buffer.indexOf("\n");
		if (buffer.length > MAX_REQUEST_BYTES) finish(undefined);
		else if (newline !== -1) finish(buffer.slice(0, newline));
	};
	const onEnd = () => finish(buffer.length > MAX_REQUEST_BYTES ? undefined : buffer);
	socket.on("data", onData);
	socket.on("end", onEnd);
	return promise;
}

function parseRequest(line: string): ConsentRequest | undefined {
	if (line.length > MAX_REQUEST_BYTES) return undefined;
	try {
		const parsed: unknown = JSON.parse(line);
		return isRequest(parsed) ? parsed : undefined;
	} catch {
		return undefined;
	}
}

function reply(socket: Socket, response: ConsentReply): void {
	socket.end(JSON.stringify(response) + "\n");
}

function reject(socket: Socket, requestId: string): void {
	reply(socket, { requestId, option: null, payloadHash: "" });
}

/** Bind the session's socket and answer each connection with one decision. */
export function openConsentServer(sessionId: string, decide: Decide): Server {
	const path = socketPath(sessionId);
	mkdirSync(dirname(path), { recursive: true });
	chmodSync(dirname(path), 0o700);
	try {
		unlinkSync(path);
	} catch {
		// No stale socket from a previous crash.
	}

	const server = createServer((socket) => {
		void handle(socket, sessionId, decide);
	});
	server.listen(path);
	return server;
}

async function handle(socket: Socket, sessionId: string, decide: Decide): Promise<void> {
	const { request, requestId } = await readRequest(socket);
	if (!request || request.sessionId !== sessionId) {
		reject(socket, requestId);
		return;
	}
	const option = await decide(request);
	reply(socket, { requestId: request.requestId, option, payloadHash: request.payloadHash });
}

/** Close the server and remove its socket file. Safe to call more than once. */
export function closeConsentServer(server: Server | undefined, sessionId: string): void {
	server?.close();
	try {
		unlinkSync(socketPath(sessionId));
	} catch {
		// Already gone.
	}
}
