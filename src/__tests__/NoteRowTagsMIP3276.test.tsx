/**
 * MIP-3276: a note's tags in the sidebar's rows (Recents and Unread, Favorites, the tree) and in
 * a task's Notes tab: the first tag and "+N", never all of them.
 */

import { List } from "@mui/joy";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FavoriteNoteItem } from "../features/notes/common/components/FavoriteNoteItem";
import { NoteTreeRenderer } from "../features/notes/common/components/NoteTreeRenderer";
import { RecentNoteItem } from "../features/notes/common/components/RecentNoteItem";
import { NoteUnreadProvider } from "../features/notes/common/context/NoteUnreadContext";
import { resetNoteTags, useNoteTags } from "../features/notes/tags/noteTagsStore";
import type { NoteManagementState } from "../hooks/notes/useNoteManagement";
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
const tag = (tagId: number, name: string) =>
    ({
        tagId,
        name,
        color: "#ffa823",
        textColor: "#000000",
        isDefault: false,
        noteCount: 1,
    }) as NoteTagWithUsage;

const useNM = {
    currentNoteType: 1,
    tabsApi: { activeTab: null },
    setCurrentNoteType: vi.fn(),
    loadNote: vi.fn(),
    isNoteFavorited: () => false,
    toggleFavorite: vi.fn(),
    isNodeExpanded: () => false,
    toggleNodeExpanded: vi.fn(),
} as unknown as NoteManagementState;

const note = (noteId: number, title: string) => ({
    noteType: 1,
    noteId,
    parentNoteId: null,
    title,
    tsUpdated: "",
});

// Note 1 has three tags, note 2 has one, note 3 none.
const Loader = () => {
    useNoteTags(me);
    return null;
};
const page = (rows: React.ReactNode) =>
    render(
        <NoteUnreadProvider value={{ isUnread: () => false, markRead: vi.fn(), unreadNotes: [] }}>
            <CssVarsProvider>
                <Loader />
                <List>{rows}</List>
            </CssVarsProvider>
        </NoteUnreadProvider>
    );

const rowOf = (title: string) =>
    screen.getByText(title).closest('[role="listitem"]') as HTMLElement;
const names = (row: HTMLElement) =>
    Array.from(row.querySelectorAll("[data-note-tag]")).map((n) => n.textContent);
const more = (row: HTMLElement) => row.querySelector("[data-note-tag-more]")?.textContent ?? null;

beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    resetNoteTags();
    api.loadNoteTags.mockResolvedValue([tag(1, "Decision"), tag(2, "Plan"), tag(3, "Retro")]);
    api.loadNoteTagLinks.mockResolvedValue([
        { noteType: 1, noteId: 1, tagIds: [1, 2, 3] },
        { noteType: 1, noteId: 2, tagIds: [2] },
    ]);
});
afterEach(cleanup);

describe("a sidebar row's tags", () => {
    it("a Recents row: the first tag and +2, on its second line", async () => {
        page(
            <>
                <RecentNoteItem
                    locate={() => "My Notes"}
                    note={note(1, "Many")}
                    noteType={1}
                    useNM={useNM}
                />
                <RecentNoteItem
                    locate={() => "My Notes"}
                    note={note(2, "One")}
                    noteType={1}
                    useNM={useNM}
                />
                <RecentNoteItem
                    locate={() => "My Notes"}
                    note={note(3, "None")}
                    noteType={1}
                    useNM={useNM}
                />
            </>
        );
        await screen.findAllByText("Decision");
        expect(names(rowOf("Many"))).toEqual(["Decision"]);
        expect(more(rowOf("Many"))).toBe("+2");
        expect(names(rowOf("One"))).toEqual(["Plan"]);
        expect(more(rowOf("One"))).toBeNull();
        expect(names(rowOf("None"))).toEqual([]);
    });

    it("a Favorites row", async () => {
        page(<FavoriteNoteItem note={note(1, "Many")} noteType={1} useNM={useNM} />);
        await screen.findByText("Decision");
        expect(names(rowOf("Many"))).toEqual(["Decision"]);
        expect(more(rowOf("Many"))).toBe("+2");
    });

    it("a tree row: colour dots in the trailing slot, names in the label (MIP-3291)", async () => {
        page(
            <>
                <NoteTreeRenderer
                    createChildNoteList={() => null}
                    currentChain={[]}
                    node={{ ...note(1, "Many"), children: [] }}
                    noteType={8}
                    useNM={useNM}
                />
                <NoteTreeRenderer
                    createChildNoteList={() => null}
                    currentChain={[]}
                    node={{ ...note(2, "One"), children: [] }}
                    noteType={8}
                    useNM={useNM}
                />
                <NoteTreeRenderer
                    createChildNoteList={() => null}
                    currentChain={[]}
                    node={{ ...note(3, "None"), children: [] }}
                    noteType={8}
                    useNM={useNM}
                />
            </>
        );
        await screen.findByText("One");
        const dots = (row: HTMLElement) => row.querySelectorAll("[data-note-tag-dot]").length;
        await vi.waitFor(() => expect(dots(rowOf("One"))).toBe(1));
        // No text chip in a tree row: the colour is the mark, the names are the label.
        expect(names(rowOf("One"))).toEqual([]);
        expect(
            rowOf("One").querySelector(".NavItem-trailing [data-note-row-tags]")
        ).not.toBeNull();
        expect(
            rowOf("One").querySelector("[data-note-row-tags]")?.getAttribute("aria-label")
        ).toBe("Plan");
        expect(dots(rowOf("Many"))).toBe(3);
        expect(more(rowOf("Many"))).toBeNull();
        expect(dots(rowOf("None"))).toBe(0);
        expect(rowOf("None").querySelector("[data-note-row-tags]")).toBeNull();
    });

    it("a tree row with more than three tags: three dots and +N", async () => {
        api.loadNoteTags.mockResolvedValue([
            tag(1, "A"),
            tag(2, "B"),
            tag(3, "C"),
            tag(4, "D"),
            tag(5, "E"),
        ]);
        api.loadNoteTagLinks.mockResolvedValue([
            { noteType: 1, noteId: 9, tagIds: [1, 2, 3, 4, 5] },
        ]);
        page(
            <NoteTreeRenderer
                createChildNoteList={() => null}
                currentChain={[]}
                node={{ ...note(9, "Lots"), children: [] }}
                noteType={8}
                useNM={useNM}
            />
        );
        await vi.waitFor(() => expect(more(rowOf("Lots"))).toBe("+2"));
        expect(rowOf("Lots").querySelectorAll("[data-note-tag-dot]").length).toBe(3);
        expect(
            rowOf("Lots").querySelector("[data-note-row-tags]")?.getAttribute("aria-label")
        ).toBe("A, B, C, D, E");
    });

    it("on a narrow row the text beside the tags gives way, not the tag (no cut chip)", async () => {
        page(
            <RecentNoteItem
                locate={() => "KDS-630 · Set `Replace` as the default"}
                note={note(1, "Many")}
                noteType={1}
                useNM={useNM}
            />
        );
        await screen.findByText("Decision");
        const row = rowOf("Many");
        const shrink = (el: Element) => getComputedStyle(el).flexShrink;
        const summary = row.querySelector("[data-note-row-tags]") as HTMLElement;
        expect(shrink(summary)).toBe("0");
        // The first chip may shrink by its label only when the summary alone is wider than the row.
        expect(shrink(summary.querySelector("[data-note-tag]")!)).toBe("1");
        expect(shrink(summary.querySelector("[data-note-tag-more]")!)).toBe("0");
        // The location text is the sibling that shrinks and is cut with an ellipsis.
        const text = summary.previousElementSibling as HTMLElement;
        expect(text.textContent).toContain("KDS-630");
        expect(shrink(text)).not.toBe("0");
        expect(getComputedStyle(text).overflow).toBe("hidden");
    });
});
