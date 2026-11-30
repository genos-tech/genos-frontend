import guideShots from "../kit/guideShots.json";
import { shotRect, type ShotName } from "../kit/shots";

/**
 * The size of a screenshot a blog post shows (`/lp/guide/<lang>/<name>.webp` or
 * `/lp/shots/<lang>/<name>.webp`), so the page reserves its space.
 */
export const pictureSize = (src: string): { width?: number; height?: number } => {
    const found = /^\/lp\/(guide|shots)\/(en|ja)\/([\w-]+)\.webp$/.exec(src);
    if (!found) return {};
    const [, kind, lang, name] = found as unknown as [string, string, "en" | "ja", string];
    const size =
        kind === "guide"
            ? (guideShots as Record<string, Record<string, { width: number; height: number }>>)[
                  name
              ]?.[lang]
            : shotRect(name as ShotName, lang);
    return size ? { width: size.width, height: size.height } : {};
};
