/**
 * MIP-3299: the note header showed every tag chip (up to 10), which squeezed the breadcrumb and
 * pushed Close and ⋮ out of the strip. The header now shows at most three chips and "+N" (the rest
 * named in its tooltip), and the group may shrink so it never takes room from the controls.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NoteTagsControl } from "../features/notes/tags/NoteTagsControl";
import { resetNoteTags } from "../features/notes/tags/noteTagsStore";
import { NoteTagsSummary } from "../features/notes/tags/NoteTagsSummary";
import type { UserProps } from "../types/admin";
import type { NoteTagWithUsage } from "../types/notes";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));

const api = vi.hoisted(() => ({
    loadNoteTags: vi.fn(),
    loadNoteTagLinks: vi.fn(),
    createNoteTag: vi.fn(),
    updateNoteTag: vi.fn(),
    deleteNoteTag: vi.fn(),
    setNoteTags: vi.fn(),
}));
vi.mock("../features/notes/tags/services/noteTags", () => api);

const me = { userId: "u1", teamId: "team-1" } as UserProps;
const make = (n: number): NoteTagWithUsage[] =>
    Array.from(
        { length: n },
        (_, i) =>
            ({
                tagId: i + 1,
                name: i === 0 ? "A very long tag name of forty chars!!!!!" : `Tag ${i + 1}`,
                color: "#ffa823",
                textColor: "#000000",
                isDefault: false,
                noteCount: 1,
            }) as NoteTagWithUsage
    );

const header = (n: number) => {
    api.loadNoteTags.mockResolvedValue(make(n));
    api.loadNoteTagLinks.mockResolvedValue([
        { noteType: 1, noteId: 10, tagIds: make(n).map((t) => t.tagId) },
    ]);
    return render(
        <CssVarsProvider>
            <NoteTagsControl myself={me} noteId={10} noteType={1} />
        </CssVarsProvider>
    );
};

beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    resetNoteTags();
});

describe("the header's tag chips", () => {
    it.each([
        [1, 1, null],
        [3, 3, null],
        [4, 3, "+1"],
        [10, 3, "+7"],
    ])("%i tags: %i chips, more = %s", async (n, shown, more) => {
        const { container } = header(n);
        await waitFor(() =>
            expect(container.querySelectorAll("[data-note-tag]")).toHaveLength(shown)
        );
        expect(container.querySelector("[data-note-tag-more]")?.textContent ?? null).toBe(more);
    });

    it("lets the group shrink so Close and ⋮ keep their room", async () => {
        const { container } = header(10);
        await screen.findByText("Tag 2");
        const group = container.querySelector("[data-note-row-tags]") as HTMLElement;
        expect(getComputedStyle(group).minWidth).toBe("0px");
        expect(getComputedStyle(group).flexShrink).toBe("1");
        const chip = container.querySelector("[data-note-tag]") as HTMLElement;
        expect(getComputedStyle(chip).flexShrink).toBe("1");
        const more = container.querySelector("[data-note-tag-more]") as HTMLElement;
        expect(getComputedStyle(more).flexShrink).toBe("0");
    });
});

describe("the summary's limit", () => {
    it("keeps showing one chip by default", () => {
        const { container } = render(
            <CssVarsProvider>
                <NoteTagsSummary tags={make(4)} />
            </CssVarsProvider>
        );
        expect(container.querySelectorAll("[data-note-tag]")).toHaveLength(1);
    });
});
