import { blockPlainText } from "../../../components/editors/safeBlocks";
import { stripUntouchedPrompts } from "./taskTemplates";

/** A body with fewer words than this does not yet say enough to start from. */
export const THIN_BODY_WORDS = 20;

// A screenshot or a table is content even with no words around it.
const CONTENT_BLOCKS = new Set(["image", "file", "video", "audio", "embed", "table"]);

type Block = { type?: string; children?: unknown[] };

// Japanese and Chinese have no spaces: about two characters carry one word.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu;

export const countWords = (text: string): number => {
    const unspaced = text.match(UNSPACED)?.length ?? 0;
    const spaced = text
        .replace(UNSPACED, " ")
        .split(/\s+/)
        .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    return spaced + Math.ceil(unspaced / 2);
};

/** Whether a task body is empty or too short. Template prompts left alone do not count. */
export const isThinTaskBody = (blocks: readonly unknown[] | null | undefined): boolean => {
    let words = 0;
    let hasContentBlock = false;
    const walk = (list: readonly unknown[]) => {
        for (const block of list) {
            const { type, children } = (block ?? {}) as Block;
            if (type && CONTENT_BLOCKS.has(type)) hasContentBlock = true;
            words += countWords(blockPlainText(block));
            if (Array.isArray(children)) walk(children);
        }
    };
    walk(stripUntouchedPrompts([...(blocks ?? [])]));
    return !hasContentBlock && words < THIN_BODY_WORDS;
};
