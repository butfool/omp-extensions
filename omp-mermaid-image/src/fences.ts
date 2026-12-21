/**
 * Rewrites closed ```` ```mermaid ```` fences in assistant Markdown.
 *
 * A fence is only recognized once its closing line is present, so partial text
 * during streaming never reaches mmdc. Unclosed fences and fences in other
 * languages are left as written.
 */
const MERMAID_FENCE = /^([ \t]{0,3})(`{3,}|~{3,})[ \t]*mermaid[ \t]*\r?\n([\s\S]*?)^[ \t]{0,3}\2[ \t]*$/gm;

export type FenceRewriter = (source: string) => string | undefined;

/**
 * The Markdown with every closed mermaid fence `rewrite` returned a string for,
 * or undefined when nothing changed (so the renderer can leave its input alone).
 */
export function rewriteMermaidFences(text: string, rewrite: FenceRewriter): string | undefined {
	if (!text.includes("mermaid")) return undefined;
	let changed = false;
	const out = text.replace(MERMAID_FENCE, (fence, _indent: string, _open: string, source: string) => {
		const replacement = rewrite(source.trim());
		if (replacement === undefined) return fence;
		changed = true;
		return replacement;
	});
	return changed ? out : undefined;
}
