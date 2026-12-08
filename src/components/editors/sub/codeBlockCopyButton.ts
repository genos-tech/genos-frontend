/**
 * The "Copy code" button on a code block (MIP-3039).
 *
 * BlockNote's code block draws a language picker and the code, nothing else. This adds a
 * second `contentEditable=false` child to the same node view: one button, top right, that
 * puts the block's text on the clipboard. It is added in `createSafeCodeBlockSpec`
 * (`genosSchemaParts.ts`), so every editor (note, task body, composer, chat bubble, read-only
 * viewer) has it. `toExternalHTML` is a different function, so the button never reaches
 * copied HTML, markdown or the headless schema.
 *
 * Plain DOM, not React: a node view here is built by ProseMirror, and the React hook
 * (`useCopyText`) cannot run in it. The strings are the editor dictionary's `genosCodeBlock`
 * entry (see `useBlockNoteDictionary`), English when an editor was built without it.
 */

export const CODE_COPY_RESET_MS = 1500;

export type CodeCopyStrings = { copy: string; copied: string; copyFailed: string };

const ENGLISH: CodeCopyStrings = {
    copy: "Copy code",
    copied: "Copied!",
    copyFailed: "Could not copy. Select the text and copy it by hand.",
};

type WithCodeCopy = { genosCodeBlock?: Partial<CodeCopyStrings> };

/** The button's strings from an editor's dictionary; any missing one is English. */
export const getCodeCopyStrings = (editor: { dictionary?: unknown }): CodeCopyStrings => ({
    ...ENGLISH,
    ...((editor.dictionary as WithCodeCopy | undefined)?.genosCodeBlock ?? {}),
});

const SVG_NS = "http://www.w3.org/2000/svg";

const icon = (path: string) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", path);
    svg.appendChild(p);
    return svg;
};
// Material "content copy", "check" and "error outline", as the CopyIconButton uses.
const COPY_PATH =
    "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z";
const CHECK_PATH = "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z";
const ERROR_PATH =
    "M11 15h2v2h-2zm0-8h2v6h-2zm.99-5C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z";

/** Select a node's text: the way out when the clipboard is missing or refuses. */
const selectContents = (node: HTMLElement) => {
    try {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(node);
        selection?.removeAllRanges();
        selection?.addRange(range);
    } catch {
        // The text is still on screen and selectable by hand.
    }
};

/**
 * Build the button for one code block. `getText` reads the block's CURRENT text at click time
 * (not the text it had when the node view was drawn); `contentDOM` is what gets selected when
 * the clipboard refuses. `destroy` clears the timer and the listeners.
 */
export const createCodeCopyButton = (
    strings: CodeCopyStrings,
    contentDOM: HTMLElement
): {
    dom: HTMLElement;
    ownsMutation: (mutation: { target: Node | null }) => boolean;
    destroy: () => void;
} => {
    const wrap = document.createElement("div");
    wrap.className = "genos-code-copy";
    wrap.contentEditable = "false";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "genos-code-copy-button";
    button.setAttribute("aria-label", strings.copy);
    button.title = strings.copy;
    button.appendChild(icon(COPY_PATH));

    const status = document.createElement("span");
    status.className = "genos-code-copy-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    let timer: number | undefined;
    const show = (state: "idle" | "copied" | "failed") => {
        button.dataset.state = state;
        const label =
            state === "copied"
                ? strings.copied
                : state === "failed"
                  ? strings.copyFailed
                  : strings.copy;
        button.title = label;
        button.setAttribute("aria-label", strings.copy);
        status.textContent = state === "idle" ? "" : label;
        button.replaceChildren(
            icon(state === "copied" ? CHECK_PATH : state === "failed" ? ERROR_PATH : COPY_PATH)
        );
    };

    // A press must not move the cursor out of the code, focus the editor or start a selection.
    const keepFocus = (event: Event) => event.preventDefault();
    const onClick = async (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        window.clearTimeout(timer);
        try {
            if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
            await navigator.clipboard.writeText(contentDOM.textContent ?? "");
            show("copied");
            timer = window.setTimeout(() => show("idle"), CODE_COPY_RESET_MS);
        } catch {
            selectContents(contentDOM);
            show("failed");
            timer = window.setTimeout(() => show("idle"), CODE_COPY_RESET_MS * 2);
        }
    };
    button.addEventListener("mousedown", keepFocus);
    button.addEventListener("click", onClick);

    wrap.append(button, status);
    return {
        dom: wrap,
        // ProseMirror watches the whole node view and REBUILDS it for a DOM change it does not
        // know: setting the "Copied" state would swap the button out under the click and the
        // check would never show. The node view returns this from `ignoreMutation`.
        ownsMutation: (mutation: { target: Node | null }) =>
            mutation.target !== null && wrap.contains(mutation.target),
        destroy: () => {
            window.clearTimeout(timer);
            button.removeEventListener("mousedown", keepFocus);
            button.removeEventListener("click", onClick);
        },
    };
};
