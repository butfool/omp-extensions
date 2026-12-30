// The consent panel. The caller supplies the title, the detail, and the options; the panel only adds
// the fact that an external script is waiting, and which session it belongs to.
//
// omp draws a rows object through `ctx.ui.custom` and feeds it raw terminal bytes, so each chunk is
// decoded into key events and then matched against the session's selector bindings. The message is
// markdown: a caller that wants SQL highlighting puts its statement in a ```sql fence.
import type { ExtensionRows, ExtensionTheme, ExtensionUiHost } from "@oh-my-pi/pi-coding-agent";
import type { KeybindingsManager } from "@oh-my-pi/pi-coding-agent/config/keybindings/keybindings";
import { listKeyId } from "@oh-my-pi/pi-coding-agent/config/keybindings/matchers";
import { decodeInput } from "@oh-my-pi/pi-tui/driver/input/decoder";
import { renderMarkdown } from "@oh-my-pi/pi-tui/text/markdown/index";
import { replaceTabs, truncate, visibleWidth, wrap } from "@oh-my-pi/pi-tui/text/width";

import type { ConsentOption } from "./socket.ts";

/** Message rows kept on a terminal too short for more; below this the panel stops being readable. */
const MIN_MESSAGE_LINES = 4;
/** Rows the panel spends on everything but the message and the options. */
const PANEL_CHROME_LINES = 9;
/** The same count once the divider and the blank rows are dropped, for a terminal too short to frame. */
const COMPACT_CHROME_LINES = 6;

export interface ConsentDialogOptions {
	ui: ExtensionUiHost;
	theme: ExtensionTheme;
	keybindings: KeybindingsManager;
	done: (option: string | undefined) => void;
	context: string;
	title: string;
	message: string;
	options: readonly ConsentOption[];
	/** Milliseconds until the panel gives up, or `null` to wait indefinitely. */
	timeoutMs: number | null;
}

export function createConsentDialog(options: ConsentDialogOptions): ExtensionRows {
	const { ui, theme, keybindings, done, context, title, message, options: choices, timeoutMs } = options;
	let selected = 0;
	let remaining: number | null = timeoutMs === null ? null : Math.ceil(timeoutMs / 1000);
	let settled = false;
	let scrollTop = 0;
	let pageSize = MIN_MESSAGE_LINES;
	let maxScroll = 0;
	let cachedLines: string[] | undefined;
	let cachedWidth: number | undefined;
	let cachedHeight: number | undefined;

	const invalidate = () => {
		cachedWidth = undefined;
		cachedHeight = undefined;
		cachedLines = undefined;
	};

	const finish = (option: string | undefined) => {
		if (settled) return;
		settled = true;
		if (timer !== undefined) clearInterval(timer);
		done(option);
	};

	const timer =
		remaining === null
			? undefined
			: setInterval(() => {
					if (remaining === null) return;
					remaining -= 1;
					if (remaining <= 0) {
						finish(undefined);
						return;
					}
					invalidate();
					ui.requestRender();
				}, 1000);

	const move = (delta: number) => {
		selected = (selected + delta + choices.length) % choices.length;
		invalidate();
		ui.requestRender();
	};

	const scrollBy = (delta: number) => {
		const next = Math.min(Math.max(scrollTop + delta, 0), maxScroll);
		if (next === scrollTop) return;
		scrollTop = next;
		invalidate();
		ui.requestRender();
	};

	return {
		render(width: number): string[] {
			const { rows: height } = ui.size();
			if (cachedLines && cachedWidth === width && cachedHeight === height) return cachedLines;
			const optionRows = optionLines(theme, choices, selected, width);
			const spacious = height - PANEL_CHROME_LINES - optionRows.length - 1;
			const compact = spacious < MIN_MESSAGE_LINES;
			const capacity = compact ? height - COMPACT_CHROME_LINES - optionRows.length - 1 : spacious;
			// Two columns go to the message's bar; markdown lays its rows out in what is left.
			const body = messageWindow(renderMarkdown(message, Math.max(width - 2, 1), { theme }), capacity, scrollTop);
			pageSize = Math.max(body.lines.length - 1, 1);
			maxScroll = Math.max(body.total - body.lines.length, 0);
			scrollTop = body.offset;
			cachedWidth = width;
			cachedHeight = height;
			cachedLines = renderPanel({
				theme,
				keybindings,
				width,
				context,
				title,
				body,
				optionRows,
				choiceCount: choices.length,
				remaining,
				compact,
			}).map((line) => truncate(line, width));
			return cachedLines;
		},
		handleInput(data: string): void {
			if (settled) return;
			// The host passes the terminal's raw bytes. It enables the kitty keyboard protocol on
			// terminals that support it and leaves it off otherwise, and this view cannot tell which,
			// so a chunk is read both ways and the reading that yields a key wins.
			const kitty = decodeInput(data, { kitty: true });
			const events = kitty.some((event) => event.type === "key") ? kitty : decodeInput(data);
			for (const event of events) {
				if (event.type !== "key" || event.key.kind === "release") continue;
				const digit = Number(event.key.text);
				if (event.key.text?.length === 1 && digit >= 1 && digit <= choices.length) {
					finish(choices[digit - 1]?.label);
					return;
				}
				switch (listKeyId(event.key, keybindings)) {
					case "up":
						move(-1);
						break;
					case "down":
						move(1);
						break;
					case "pageUp":
						scrollBy(-pageSize);
						break;
					case "pageDown":
						scrollBy(pageSize);
						break;
					case "enter":
						finish(choices[selected]?.label);
						break;
					case "escape":
						finish(undefined);
						break;
				}
			}
		},
		dispose(): void {
			// The host dropped the view (session switch, replaced panel): settle with no answer so
			// the request that opened it releases its blocked hold and the script gets a reply.
			finish(undefined);
		},
	};
}

function renderPanel(input: {
	theme: ExtensionTheme;
	keybindings: KeybindingsManager;
	width: number;
	context: string;
	title: string;
	body: MessageWindow;
	optionRows: readonly string[];
	choiceCount: number;
	remaining: number | null;
	compact: boolean;
}): string[] {
	const { theme, width } = input;
	const box = theme.symbols.box;
	const rule = theme.fg("border", box.horizontal.repeat(Math.max(width, 0)));
	const divider = theme.fg("borderMuted", box.horizontal.repeat(Math.max(width, 0)));
	const rows = [rule, headline(theme, width, input.remaining), theme.fg("muted", input.context)];
	if (input.compact) {
		rows.push(titleLine(theme, width, input.title, input.body));
		rows.push(...messageLines(theme, input.body));
		rows.push(...input.optionRows);
	} else {
		rows.push(divider, titleLine(theme, width, input.title, input.body), "");
		rows.push(...messageLines(theme, input.body), "");
		rows.push(...input.optionRows, "");
	}
	rows.push(theme.fg("dim", hint(input.keybindings, input.choiceCount, input.body.total > input.body.lines.length)), rule);
	return rows;
}

function headline(theme: ExtensionTheme, width: number, remaining: number | null): string {
	const mark = theme.symbols.symbol("status.warning") || "!";
	const waiting = "\u5916\u90e8\u811a\u672c\u6b63\u5728\u7b49\u5f85\u4f60\u7684\u51b3\u5b9a";
	const left = theme.bold(theme.fg("warning", `${mark} ${waiting}`));
	const right =
		remaining === null
			? theme.bold(theme.fg("muted", "\u4e0d\u9650\u65f6"))
			: theme.bold(theme.fg(remaining <= 15 ? "error" : "warning", `${remaining}s`));
	const gap = width - visibleWidth(left) - visibleWidth(right);
	return gap > 1 ? left + " ".repeat(gap) + right : left;
}

interface MessageWindow {
	readonly lines: readonly string[];
	readonly offset: number;
	readonly total: number;
}

/** The rows on screen: as many as the terminal leaves room for, from `scroll` down. */
function messageWindow(rows: readonly string[], capacity: number, scroll: number): MessageWindow {
	const visible = Math.min(rows.length, Math.max(capacity, MIN_MESSAGE_LINES));
	const offset = Math.min(Math.max(scroll, 0), Math.max(rows.length - visible, 0));
	return { lines: rows.slice(offset, offset + visible), offset, total: rows.length };
}

function messageLines(theme: ExtensionTheme, body: MessageWindow): string[] {
	const bar = theme.fg("accent", theme.symbols.box.vertical);
	return body.lines.map((line) => (line === "" ? bar : `${bar} ${line}`));
}

/** The title, with the visible slice of a longer message on the right. */
function titleLine(theme: ExtensionTheme, width: number, title: string, body: MessageWindow): string {
	const left = theme.bold(theme.fg("accent", title));
	if (body.total <= body.lines.length) return left;
	const right = theme.fg("muted", `${body.offset + 1}\u2013${body.offset + body.lines.length}/${body.total}`);
	const gap = width - visibleWidth(left) - visibleWidth(right);
	return gap > 1 ? left + " ".repeat(gap) + right : left;
}

function optionLines(
	theme: ExtensionTheme,
	choices: readonly ConsentOption[],
	selected: number,
	width: number,
): string[] {
	const lines: string[] = [];
	choices.forEach((choice, index) => {
		const active = index === selected;
		const marker = active ? theme.fg("accent", "\u258e") : " ";
		const number = theme.fg(active ? "accent" : "muted", String(index + 1));
		const label = active ? theme.bold(theme.fg("accent", choice.label)) : theme.fg("text", choice.label);
		lines.push(band(theme, width, `${marker} ${number}  ${label}`, active));
		if (choice.description) {
			const color = active ? "text" : "muted";
			for (const line of wrap(replaceTabs(choice.description), Math.max(width - 7, 1))) {
				lines.push(band(theme, width, `     ${theme.fg(color, line)}`, active));
			}
		}
	});
	return lines;
}

/** One row of an option. The selected option's rows fill the width with `selectedBg`. */
function band(theme: ExtensionTheme, width: number, content: string, active: boolean): string {
	if (!active) return content;
	const gap = width - visibleWidth(content);
	const padded = gap > 0 ? content + " ".repeat(gap) : content;
	return theme.bg("selectedBg", padded);
}

function hint(keybindings: KeybindingsManager, count: number, scrollable: boolean): string {
	const confirm = keybindings.keysFor("tui.select.confirm")[0] ?? "enter";
	const cancel = keybindings.keysFor("tui.select.cancel")[0] ?? "escape";
	const parts = [`\u2191\u2193 \u79fb\u52a8`, `${confirm} \u9009\u62e9`, `${cancel} \u53d6\u6d88`];
	if (scrollable) {
		const up = keybindings.keysFor("tui.select.pageUp")[0] ?? "pageUp";
		const down = keybindings.keysFor("tui.select.pageDown")[0] ?? "pageDown";
		parts.push(`${up}/${down} \u7ffb\u770b`);
	}
	parts.push(`1-${count} \u76f4\u63a5\u9009`);
	return parts.join("    ");
}
