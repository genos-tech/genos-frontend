/**
 * Mobile audit D2 (MIP-2870): the To-Do item checkbox has a 44 px hit area on a phone and looks
 * the same. (The To-Do text fields were measured at 16 px already: the add-item and title inputs
 * sit above the global input floor in App.css and the notes editor is 16 px.) Source check, as
 * layout is not computed in jsdom; the browser measurement is in the PR.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

describe("To-Do on a phone", () => {
    it("the checkbox grows its hit area on a phone only", () => {
        expect(src("features/chat/components/todo/TodoItemRow.tsx")).toContain(
            '"& .MuiCheckbox-action": { inset: { xs: "-14px", sm: 0 } }'
        );
    });

    it("the global 16 px floor for inputs on touch phones is still in place", () => {
        expect(src("App.css")).toMatch(
            /@media \(max-width: 899\.95px\) and \(any-pointer: coarse\) \{\s*input,\s*textarea,\s*select \{\s*font-size: max\(16px, 1em\) !important;/
        );
    });
});
