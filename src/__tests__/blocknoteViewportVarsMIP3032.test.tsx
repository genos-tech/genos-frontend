/**
 * MIP-3032: switching tasks spent about 30 ms in one BlockNote layout effect.
 *
 * BlockNote's formatting toolbar (`useVirtualKeyboard`) keeps five `--bn-vv-*` custom
 * properties on `<html>`. Every editor that mounted wrote all five, reading
 * `visualViewport` between the writes, and the last editor to unmount removed them. A task
 * switch replaces the pane's editor, so the properties were removed and written again in the
 * same commit: each write invalidated the style of the whole page and the next read forced a
 * full recalc before the task could be painted.
 *
 * Fixed in `patches/@blocknote+react+0.57.0.patch`: only values that changed are written, and
 * the removal waits until the commit is over and happens only when no editor is left. Real
 * BlockNote and real BlockNoteView.
 */
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const VARS = ["--bn-vv-top", "--bn-vv-left", "--bn-vv-width", "--bn-vv-height", "--bn-vv-scale"];

const Body = () => {
    const editor = useCreateBlockNote();
    return <BlockNoteView editor={editor} />;
};

const root = () => document.documentElement.style;
const touched = (spy: { mock: { calls: unknown[][] } }): string[] =>
    spy.mock.calls.map((c) => String(c[0])).filter((name) => VARS.includes(name));

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("BlockNote viewport properties on <html> (MIP-3032)", () => {
    it("are set while an editor is mounted", () => {
        render(<Body key="a" />);
        for (const name of VARS) expect(root().getPropertyValue(name)).not.toBe("");
    });

    it("are not removed and written again when one editor replaces another", async () => {
        const view = render(<Body key="a" />);
        const set = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty");
        const removed = vi.spyOn(CSSStyleDeclaration.prototype, "removeProperty");

        // The task pane's switch: the old editor unmounts and the new one mounts in one commit.
        view.rerender(<Body key="b" />);
        await act(async () => {});

        expect(touched(removed)).toEqual([]);
        expect(touched(set)).toEqual([]);
        for (const name of VARS) expect(root().getPropertyValue(name)).not.toBe("");
    });

    it("are removed once no editor is left", async () => {
        const view = render(<Body key="a" />);
        view.unmount();
        await act(async () => {});
        for (const name of VARS) expect(root().getPropertyValue(name)).toBe("");
    });
});
