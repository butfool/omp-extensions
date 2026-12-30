// The transcript row for one consent decision. Collapsed it is one summary line; with the
// transcript expanded (ctrl+o) it opens into the panel's layout: the title and answer, the
// project and session, the caller's message rendered as markdown, and every option with the
// chosen one marked.
import { basename } from "node:path";

import type { ExtensionRows, ExtensionTheme } from "@oh-my-pi/pi-coding-agent";
import { renderMarkdown } from "@oh-my-pi/pi-tui/text/markdown/index";
import { padTo, replaceTabs, truncate, wrap } from "@oh-my-pi/pi-tui/text/width";

import type { ConsentOption } from "./socket.ts";

export const CONSENT_MESSAGE_TYPE = "ipc-consent";

/** What the transcript keeps for one answered request; stored as the custom message's `details`. */
export interface ConsentRecord {
	requestId: string;
	sessionId: string;
	app: string;
	cwd: string;
	title: string;
	message: string;
	options: readonly ConsentOption[];
	payloadHash: string;
	selected: string | null;
}

export function consentSummary(record: ConsentRecord): string {
	const title = record.title.replace(/\s+/g, " ").trim();
	const outcome = record.selected === null ? "未授权" : record.selected.replace(/\s+/g, " ").trim();
	const app = appLabel(record);
	return app ? `外部脚本确认 · ${app} · ${title} → ${outcome}` : `外部脚本确认 · ${title} → ${outcome}`;
}

/** The name the caller reported, whitespace collapsed; records written before the field carry none. */
function appLabel(record: ConsentRecord): string {
	return (record.app ?? "").replace(/\s+/g, " ").trim();
}

export function createConsentMessageView(
	record: ConsentRecord | undefined,
	fallback: string,
	theme: ExtensionTheme,
	expanded: boolean,
): ExtensionRows {
	let cachedWidth: number | undefined;
	let cachedRows: string[] | undefined;
	return {
		render(width: number): readonly string[] {
			if (cachedRows && cachedWidth === width) return cachedRows;
			cachedWidth = width;
			if (!expanded) {
				cachedRows = [record ? briefRow(record, width, theme) : briefFallbackRow(fallback, width, theme)];
				return cachedRows;
			}
			const contentWidth = Math.max(1, width - 4);
			const content = record ? recordRows(record, theme, contentWidth) : fallbackRows(fallback, theme, contentWidth);
			cachedRows = framedRows(theme, content, width);
			return cachedRows;
		},
	};
}

/** One-line summary shown while the transcript is collapsed. */
function briefRow(record: ConsentRecord, width: number, theme: ExtensionTheme): string {
	const title = record.title.replace(/\s+/g, " ").trim();
	const outcome = record.selected === null ? "未授权" : record.selected.replace(/\s+/g, " ").trim();
	const styledOutcome =
		record.selected === null
			? theme.fg("warning", outcome)
			: theme.bold(theme.fg("success", outcome));
	const app = appLabel(record);
	const source = app ? `${app} · ` : "";
	return truncate(
		`${theme.fg("muted", "外部脚本确认 · ")}${theme.fg("muted", source)}${theme.bold(theme.fg("accent", title))}${theme.fg("muted", " → ")}${styledOutcome}`,
		width,
	);
}

function briefFallbackRow(text: string, width: number, theme: ExtensionTheme): string {
	return truncate(theme.fg("text", text.replace(/\s+/g, " ").trim()), width);
}

function recordRows(record: ConsentRecord, theme: ExtensionTheme, width: number): string[] {
	const title = record.title.replace(/\s+/g, " ").trim();
	const outcome = record.selected === null ? "未授权" : record.selected.replace(/\s+/g, " ").trim();
	const app = appLabel(record);
	const heading = app ? `外部脚本确认 · ${app} · ${title} → ${outcome}` : `外部脚本确认 · ${title} → ${outcome}`;
	const rows: string[] = [];

	for (const line of wrap(heading, width)) {
		rows.push(theme.bold(theme.fg("accent", line)));
	}
	const where = basename(record.cwd) || record.cwd;
	rows.push(theme.fg("muted", truncate(`${where} · ${record.sessionId.slice(0, 8)} · 请求 ${record.requestId || "—"}`, width)));
	rows.push(theme.fg("muted", truncate(`工作区 ${record.cwd}`, width)));

	if (record.message.length > 0) {
		rows.push("");
		const bar = theme.fg("accent", theme.symbols.box.vertical);
		for (const line of renderMarkdown(record.message, Math.max(width - 2, 1), { theme })) {
			rows.push(truncate(line === "" ? bar : `${bar} ${line}`, width));
		}
	}

	rows.push("");
	rows.push(theme.fg("muted", "选项"));
	for (const option of record.options) {
		const chosen = record.selected === option.label;
		const marker = chosen ? theme.fg("success", "✓") : theme.fg("muted", "·");
		const label = chosen ? theme.bold(theme.fg("success", option.label)) : theme.fg("text", option.label);
		rows.push(truncate(`${marker} ${label}`, width));
		if (option.description) {
			for (const line of wrap(replaceTabs(option.description), Math.max(width - 4, 1))) {
				rows.push(truncate(`    ${theme.fg("muted", line)}`, width));
			}
		}
	}
	if (record.payloadHash.length > 0) {
		rows.push("");
		rows.push(theme.fg("dim", truncate(`payloadHash ${record.payloadHash}`, width)));
	}
	return rows;
}

/** A rounded box around the record, one cell of padding inside the border. */
function framedRows(theme: ExtensionTheme, rows: readonly string[], width: number): string[] {
	if (width < 4) return rows.map((row) => truncate(row, width));
	const box = theme.symbols.box;
	const inner = width - 2;
	const contentWidth = inner - 2;
	const border = (text: string) => theme.fg("border", text);
	const edge = border(box.vertical);
	const framed = [border(`${box.topLeft}${box.horizontal.repeat(inner)}${box.topRight}`)];
	for (const row of rows) {
		framed.push(`${edge} ${padTo(truncate(row, contentWidth), contentWidth)} ${edge}`);
	}
	framed.push(border(`${box.bottomLeft}${box.horizontal.repeat(inner)}${box.bottomRight}`));
	return framed;
}

/** Older or renderer-less rows: the stored summary text, never dropped. */
function fallbackRows(text: string, theme: ExtensionTheme, width: number): string[] {
	return text
		.split("\n")
		.flatMap((line) => wrap(replaceTabs(line), width))
		.map((line) => truncate(theme.fg("text", line), width));
}
