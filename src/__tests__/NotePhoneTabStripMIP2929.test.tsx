/**
 * The open-note tab strip on a phone (MIP-2929): not drawn for a single open note.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NoteTabStrip } from "../features/notes/common/components/NoteTabStrip";

const mobile = vi.hoisted(() => ({ value: true }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => mobile.value }));

const strip = (count: number) =>
    render(
        <CssVarsProvider>
            <NoteTabStrip
                selectedIndex={0}
                tabs={Array.from({ length: count }, (_, i) => ({
                    noteType: 1,
                    noteId: i + 1,
                    title: `Note ${i + 1}`,
                }))}
                onCloseTab={vi.fn()}
                onSelect={vi.fn()}
            />
        </CssVarsProvider>
    );

describe("the open-note tab strip on a phone (MIP-2929)", () => {
    beforeEach(() => {
        mobile.value = true;
    });

    it("is not drawn for one open note", () => {
        const { container } = strip(1);
        expect(getComputedStyle(container.firstElementChild!).display).toBe("none");
    });

    it("comes back with a second tab", () => {
        const { container } = strip(2);
        expect(getComputedStyle(container.firstElementChild!).display).not.toBe("none");
    });

    it("is never hidden on a wide screen", () => {
        mobile.value = false;
        strip(1);
        expect(screen.getByRole("tablist")).toBeTruthy();
    });
});
