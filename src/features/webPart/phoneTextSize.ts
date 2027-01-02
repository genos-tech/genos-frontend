/**
 * The iPhone's text size, for a page the phone app shows.
 *
 * The app asks for it with `-webkit-text-size-adjust` on the page's root. WebKit multiplies that
 * again at each level of nested text, so at 214% a note's name was drawn hundreds of points high,
 * over the page (MIP-4358). So the property is switched off here, and the same percentage sizes the
 * root font instead: the type scale is in rem, and the editor is told in one rule.
 */
const ASKED = "-webkit-text-size-adjust";
const SCALE = "--genos-text-scale";
/** Said on the window after a size is applied, for what has measured itself. */
export const TEXT_SIZE_EVENT = "genos-text-size";

/** From here a control goes below its words (`data-large-text`). */
const LARGE_PERCENT = 120;

const RULES = `
html[data-genos-text], html[data-genos-text] * { -webkit-text-size-adjust: 100% !important; text-size-adjust: 100% !important; }
html[data-genos-text] .bn-default-styles { font-size: calc(16px * var(${SCALE})); }
`;

export function followPhoneTextSize(root: HTMLElement = document.documentElement): () => void {
    let applied = "";
    const apply = () => {
        const asked = root.style.getPropertyValue(ASKED);
        if (asked === applied) return;
        applied = asked;
        const percent = parseFloat(asked);
        // Nothing asked: a browser, or an app that no longer asks this way.
        if (!(percent > 0)) return;
        if (!document.getElementById("genos-phone-text")) {
            const style = document.createElement("style");
            style.id = "genos-phone-text";
            style.textContent = RULES;
            document.head.appendChild(style);
        }
        root.setAttribute("data-genos-text", "");
        root.style.fontSize = `${percent}%`;
        root.style.setProperty(SCALE, String(percent / 100));
        root.toggleAttribute("data-large-text", percent >= LARGE_PERCENT);
        window.dispatchEvent(new Event(TEXT_SIZE_EVENT));
    };
    apply();
    // The app asks again when the size is changed while the page is open.
    const watch = new MutationObserver(apply);
    watch.observe(root, { attributes: true, attributeFilter: ["style"] });
    return () => watch.disconnect();
}
