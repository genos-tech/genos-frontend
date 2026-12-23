/**
 * Black or white, whichever reads on a `#rrggbb` fill. The tag and label
 * color picker (`TagColorPickerMenu`) stores this as a color's `textColor`,
 * and the API applies the same rule (`text_color_for`) when the agent makes
 * a project label, so a label made by a tool looks like one picked by hand.
 * One copy, so the picker and the agent's approval card cannot drift.
 */
export const getContrastTextColor = (hex: string): "black" | "white" => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? "black" : "white";
};

const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance of `#rgb` / `#rrggbb`, or null when the value is not a hex colour. */
const luminanceOf = (hex: string): number | null => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** WCAG contrast ratio of two hex colours (1 to 21); 1 when either cannot be read. */
export const contrastRatio = (a: string, b: string): number => {
    const la = luminanceOf(a);
    const lb = luminanceOf(b);
    if (la === null || lb === null) return 1;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/**
 * Black or white, whichever has the higher WCAG contrast on `background`: at least 4.58:1 on any
 * colour, so small chip text passes AA. `getContrastTextColor` (the stored `textColor`) cuts on
 * luminance instead and leaves mid-tones such as Green at 2.4:1; chips that must pass AA use this.
 * An unreadable value (not hex) gets white, the old default.
 */
export const readableTextColor = (background: string): "black" | "white" => {
    const l = luminanceOf(background);
    if (l === null) return "white";
    // Contrast against black is (l + 0.05) / 0.05 and against white 1.05 / (l + 0.05).
    return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? "black" : "white";
};
