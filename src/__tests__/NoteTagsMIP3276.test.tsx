/**
 * MIP-3276: tags on notes. The store (vocabulary + links, optimistic writes), the header control,
 * the dialog, the sidebar filter and the pure filter.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useNoteFilter } from "../features/notes/common/hooks/useNoteFilter";
import { filterNotesByTitle } from "../features/notes/common/utils/filterNotes";
import { ModalNoteTags } from "../features/notes/tags/ModalNoteTags";
import { NoteTagFilterMenu } from "../features/notes/tags/NoteTagFilterMenu";
import { NoteTagsControl } from "../features/notes/tags/NoteTagsControl";
import {
    noteTagKey,
    refreshNoteTags,
    refreshNoteTagsIfLoaded,
    resetNoteTags,
    useNoteRowTags,
    useNoteTags,
} from "../features/notes/tags/noteTagsStore";
import { NoteRowTags, NoteTagsSummary } from "../features/notes/tags/NoteTagsSummary";
import type { UserProps } from "../types/admin";
import type { NoteTagWithUsage } from "../types/notes";

const auth = vi.hoisted(() => ({ accessToken: "token-1" }));
vi.mock("../context/authState", () => ({ useAuth: () => auth }));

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

const tag = (tagId: number, name: string, extra: Partial<NoteTagWithUsage> = {}) =>
    ({
        tagId,
        name,
        color: "#ffa823",
        textColor: "#000000",
        isDefault: false,
        noteCount: 0,
        ...extra,
    }) as NoteTagWithUsage;

const VOCAB = [
    tag(1, "Decision", { isDefault: true, noteCount: 2 }),
    tag(2, "Findings", { isDefault: true, noteCount: 1 }),
    tag(3, "Plan", { isDefault: true }),
    tag(4, "Retro"),
];

const seed = (links = [{ noteType: 1, noteId: 10, tagIds: [1] }]) => {
    api.loadNoteTags.mockResolvedValue(VOCAB);
    api.loadNoteTagLinks.mockResolvedValue(links);
};

const withTheme = (ui: React.ReactElement) => <CssVarsProvider>{ui}</CssVarsProvider>;
const settle = () => act(async () => void (await Promise.resolve()));

beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    resetNoteTags();
    auth.accessToken = "token-1";
    seed();
});

describe("noteTagKey", () => {
    it("names the Shared (4) and Team (8) aliases as the personal family", () => {
        expect(noteTagKey(4, 7)).toBe("1:7");
        expect(noteTagKey(8, 7)).toBe("1:7");
        expect(noteTagKey(2, 7)).toBe("2:7");
        expect(noteTagKey(3, 7)).toBe("3:7");
    });
});

describe("the tags store", () => {
    it("reads the vocabulary and the links once per team", async () => {
        const { result, rerender } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));
        rerender();
        expect(api.loadNoteTags).toHaveBeenCalledTimes(1);
        expect(result.current.tags.map((t) => t.name)).toEqual([
            "Decision",
            "Findings",
            "Plan",
            "Retro",
        ]);
        expect(result.current.tagsOf(1, 10).map((t) => t.name)).toEqual(["Decision"]);
        // The Shared / Team alias of a personal note reads the same row.
        expect(result.current.tagsOf(8, 10).map((t) => t.name)).toEqual(["Decision"]);
        expect(result.current.tagsOf(2, 10)).toEqual([]);
    });

    it("gives the same array while nothing changed, so a memoized row stays put", async () => {
        const { result } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));
        expect(result.current.tagsOf(1, 10)).toBe(result.current.tagsOf(1, 10));
    });

    it("shows a write at once, and takes it back when the server refuses", async () => {
        const { result } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));

        let resolveSave: (v: unknown) => void = () => {};
        api.setNoteTags.mockReturnValueOnce(new Promise((r) => (resolveSave = r)));
        let done: Promise<boolean> = Promise.resolve(false);
        act(() => {
            done = result.current.setTags(1, 10, [1, 3]);
        });
        expect(result.current.tagsOf(1, 10).map((t) => t.name)).toEqual(["Decision", "Plan"]);
        expect(api.setNoteTags).toHaveBeenCalledWith(
            me,
            { noteType: 1, noteId: 10 },
            [1, 3],
            "token-1"
        );

        await act(async () => {
            resolveSave(undefined);
            expect(await done).toBe(false);
        });
        expect(result.current.tagsOf(1, 10).map((t) => t.name)).toEqual(["Decision"]);
    });

    it("an accepted write reads the team's tags again (the counts moved)", async () => {
        const { result } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));
        api.setNoteTags.mockResolvedValueOnce([VOCAB[0], VOCAB[3]]);
        await act(async () => {
            expect(await result.current.setTags(1, 10, [1, 4])).toBe(true);
        });
        expect(api.loadNoteTags).toHaveBeenCalledTimes(2);
    });

    it("a failed read keeps what the store had", async () => {
        const { result } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));
        api.loadNoteTags.mockResolvedValueOnce(undefined);
        await act(async () => {
            expect(await refreshNoteTags(me, "token-1")).toBe(false);
        });
        expect(result.current.tags).toHaveLength(4);
    });

    it("the change-feed loader reads only a team that was read before", async () => {
        expect(await refreshNoteTagsIfLoaded(me, "token-1")).toBe(true);
        expect(api.loadNoteTags).not.toHaveBeenCalled();
        const { result } = renderHook(() => useNoteTags(me));
        await waitFor(() => expect(result.current.loaded).toBe(true));
        await refreshNoteTagsIfLoaded(me, "token-1");
        expect(api.loadNoteTags).toHaveBeenCalledTimes(2);
    });

    it("another team starts empty, not with the last team's tags", async () => {
        const { result, rerender } = renderHook(({ who }) => useNoteTags(who), {
            initialProps: { who: me },
        });
        await waitFor(() => expect(result.current.loaded).toBe(true));
        api.loadNoteTags.mockResolvedValue([tag(9, "Other")]);
        api.loadNoteTagLinks.mockResolvedValue([]);
        rerender({ who: { ...me, teamId: "team-2" } as UserProps });
        expect(result.current.tags).toEqual([]);
        await waitFor(() => expect(result.current.tags.map((t) => t.name)).toEqual(["Other"]));
    });
});

describe("the header control", () => {
    it("shows the chips and no button: adding is the ⋮ menu's", async () => {
        render(withTheme(<NoteTagsControl myself={me} noteId={10} noteType={1} />));
        await screen.findByText("Decision");
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("an untagged note shows nothing", async () => {
        const { container } = render(
            withTheme(<NoteTagsControl myself={me} noteId={99} noteType={1} />)
        );
        await settle();
        await waitFor(() => expect(api.loadNoteTags).toHaveBeenCalled());
        expect(container.querySelector("[data-note-tag]")).toBeNull();
    });
});

describe("a list row's tags", () => {
    const some = (n: number) => VOCAB.slice(0, n);

    it("one tag shows as itself, with no +N", () => {
        const { container } = render(withTheme(<NoteTagsSummary tags={some(1)} />));
        expect(container.querySelectorAll("[data-note-tag]")).toHaveLength(1);
        expect(container.querySelector("[data-note-tag-more]")).toBeNull();
    });

    it("two or more show the first and +N for the rest, never all of them", () => {
        const { container } = render(withTheme(<NoteTagsSummary tags={some(4)} />));
        expect(
            Array.from(container.querySelectorAll("[data-note-tag]")).map((n) =>
                n.getAttribute("data-note-tag")
            )
        ).toEqual(["Decision"]);
        expect(container.querySelector("[data-note-tag-more]")?.textContent).toBe("+3");
    });

    it("no tags is nothing", () => {
        const { container } = render(withTheme(<NoteTagsSummary tags={[]} />));
        expect(container.innerHTML).toBe("");
    });

    it("a row reads its own note's tags from the store", async () => {
        api.loadNoteTagLinks.mockResolvedValue([
            { noteType: 1, noteId: 10, tagIds: [1, 2, 4] },
            { noteType: 2, noteId: 10, tagIds: [3] },
        ]);
        const Loader = () => {
            useNoteTags(me);
            return null;
        };
        const { container } = render(
            withTheme(
                <>
                    <Loader />
                    <div data-testid="a">
                        <NoteRowTags noteId={10} noteType={8} />
                    </div>
                    <div data-testid="b">
                        <NoteRowTags noteId={10} noteType={2} />
                    </div>
                    <div data-testid="c">
                        <NoteRowTags noteId={11} noteType={1} />
                    </div>
                </>
            )
        );
        await screen.findAllByText("Decision");
        const at = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement;
        expect(at("a").querySelector("[data-note-tag]")?.textContent).toBe("Decision");
        expect(at("a").querySelector("[data-note-tag-more]")?.textContent).toBe("+2");
        expect(at("b").querySelector("[data-note-tag]")?.textContent).toBe("Plan");
        expect(at("b").querySelector("[data-note-tag-more]")).toBeNull();
        expect(at("c").innerHTML).toBe("");
    });

    it("useNoteRowTags gives the same array while nothing changed", async () => {
        const { result } = renderHook(() => {
            useNoteTags(me);
            return useNoteRowTags(1, 10);
        });
        await waitFor(() => expect(result.current).toHaveLength(1));
        const first = result.current;
        await settle();
        expect(result.current).toBe(first);
    });
});

describe("the tag dialog", () => {
    const open = async () => {
        const onClose = vi.fn();
        render(
            withTheme(
                <ModalNoteTags
                    myself={me}
                    note={{ noteType: 1, noteId: 10 }}
                    open
                    onClose={onClose}
                />
            )
        );
        await screen.findByText("Retro");
        return onClose;
    };

    it("saves the ticked tags, in the vocabulary's order", async () => {
        api.setNoteTags.mockResolvedValue([]);
        const onClose = await open();
        // Decision is on; add Retro and Plan.
        fireEvent.click(screen.getByText("Retro"));
        fireEvent.click(screen.getByText("Plan"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(api.setNoteTags).toHaveBeenCalledWith(
            me,
            { noteType: 1, noteId: 10 },
            [1, 3, 4],
            "token-1"
        );
    });

    it("takes a tag off when its chip is clicked again", async () => {
        api.setNoteTags.mockResolvedValue([]);
        const onClose = await open();
        fireEvent.click(screen.getByText("Decision"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(api.setNoteTags.mock.calls[0][2]).toEqual([]);
    });

    it("keeps the dialog open and says so when the save fails", async () => {
        api.setNoteTags.mockResolvedValue(undefined);
        const onClose = await open();
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await screen.findByText("Couldn't save the tags.");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("a default tag cannot be deleted, another can", async () => {
        await open();
        const row = (name: string) =>
            document.querySelector(`[data-note-tag-row="${name}"]`) as HTMLElement;
        expect(row("Decision").querySelector('[aria-label="Delete"]')).toBeNull();
        expect(
            row("Retro").querySelector("button svg[data-testid='DeleteOutlineRoundedIcon']")
        ).not.toBeNull();
    });

    // MIP-3301: delete is team-wide and Cancel cannot undo it, so a tag on notes asks first.
    const trash = (name: string) =>
        (document.querySelector(`[data-note-tag-row="${name}"]`) as HTMLElement).querySelector(
            "button svg[data-testid='DeleteOutlineRoundedIcon']"
        )!.parentElement as HTMLElement;

    it("asks before deleting a tag that is on notes, naming the count", async () => {
        api.loadNoteTags.mockResolvedValue([...VOCAB, tag(8, "Design", { noteCount: 3 })]);
        api.deleteNoteTag.mockResolvedValue(true);
        await act(async () => resetNoteTags());
        render(
            withTheme(
                <ModalNoteTags
                    myself={me}
                    note={{ noteType: 1, noteId: 10 }}
                    open
                    onClose={vi.fn()}
                />
            )
        );
        await screen.findByText("Design");
        fireEvent.click(trash("Design"));
        await screen.findByText("It is on 3 note(s). Deleting it removes it from all of them.");
        expect(api.deleteNoteTag).not.toHaveBeenCalled();

        // Cancel keeps the tag.
        fireEvent.click(screen.getAllByRole("button", { name: "Cancel" }).at(-1)!);
        await waitFor(() => expect(screen.queryByText(/Deleting it removes it/)).toBeNull());
        expect(api.deleteNoteTag).not.toHaveBeenCalled();

        // Confirm deletes it.
        fireEvent.click(trash("Design"));
        await screen.findByText(/Deleting it removes it/);
        fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
        await waitFor(() => expect(api.deleteNoteTag).toHaveBeenCalledTimes(1));
    });

    it("deletes a tag that is on no note at once", async () => {
        api.deleteNoteTag.mockResolvedValue(true);
        await open();
        fireEvent.click(trash("Retro"));
        await waitFor(() => expect(api.deleteNoteTag).toHaveBeenCalledTimes(1));
        expect(screen.queryByText(/Deleting it removes it/)).toBeNull();
    });

    it("creates a tag, ticks it, and refuses a name the team has in another case", async () => {
        api.createNoteTag.mockResolvedValue(tag(7, "Spike"));
        await open();
        const field = screen.getByPlaceholderText("New tag name");
        const create = screen.getByRole("button", { name: "Create" });

        fireEvent.change(field, { target: { value: "decision" } });
        expect(create).toBeDisabled();

        fireEvent.change(field, { target: { value: "  Spike " } });
        expect(create).not.toBeDisabled();
        fireEvent.click(create);
        await waitFor(() => expect(api.createNoteTag).toHaveBeenCalled());
        expect(api.createNoteTag.mock.calls[0][1]).toMatchObject({ name: "Spike" });
    });

    it("refuses an eleventh tag on one note", async () => {
        const many = Array.from({ length: 12 }, (_, i) => tag(i + 1, `T${i + 1}`));
        api.loadNoteTags.mockResolvedValue(many);
        api.loadNoteTagLinks.mockResolvedValue([
            { noteType: 1, noteId: 10, tagIds: many.slice(0, 10).map((t) => t.tagId) },
        ]);
        render(
            withTheme(
                <ModalNoteTags
                    myself={me}
                    note={{ noteType: 1, noteId: 10 }}
                    open
                    onClose={() => {}}
                />
            )
        );
        await screen.findByText("T11");
        fireEvent.click(screen.getByText("T11"));
        await screen.findByText("A note can have up to 10 tags.");
    });
});

describe("the sidebar's Filter by tag button", () => {
    const menu = (selected: number[], handlers = {}) =>
        render(
            withTheme(
                <NoteTagFilterMenu
                    selected={selected}
                    tags={VOCAB}
                    onClear={() => {}}
                    onToggle={() => {}}
                    {...handlers}
                />
            )
        );

    it("lists no tag until it is clicked", () => {
        menu([]);
        expect(document.querySelector("[data-note-tag-toggle]")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Filter by tag" }));
        expect(
            Array.from(document.querySelectorAll("[data-note-tag-toggle]")).map((n) =>
                n.getAttribute("data-note-tag-toggle")
            )
        ).toEqual(["Decision", "Findings", "Plan", "Retro"]);
    });

    it("ticks a tag, keeps the menu open, and shows the pick on the button", () => {
        const onToggle = vi.fn();
        menu([1], { onToggle });
        const button = screen.getByRole("button", { name: "Filter by tag (1)" });
        fireEvent.click(button);
        fireEvent.click(screen.getByText("Findings"));
        expect(onToggle).toHaveBeenCalledWith(2);
        expect(document.querySelector("[data-note-tag-toggle]")).not.toBeNull();
    });

    it("offers Clear only while a tag is ticked", () => {
        const onClear = vi.fn();
        const { unmount } = menu([], { onClear });
        fireEvent.click(screen.getByRole("button", { name: "Filter by tag" }));
        expect(screen.queryByText("Clear tag filter")).toBeNull();
        unmount();

        menu([1], { onClear });
        fireEvent.click(screen.getByRole("button", { name: "Filter by tag (1)" }));
        fireEvent.click(screen.getByText("Clear tag filter"));
        expect(onClear).toHaveBeenCalled();
    });

    it("a click in the menu is not a click outside the filter", () => {
        const { result } = renderHook(() => useNoteFilter());
        act(() => result.current.toggleTag(1));
        const bar = document.createElement("div");
        const menuEl = document.createElement("div");
        menuEl.setAttribute("data-note-filter-inside", "");
        const row = document.createElement("span");
        menuEl.appendChild(row);
        document.body.append(bar, menuEl);
        (result.current.barRef as { current: HTMLDivElement | null }).current = bar;
        // The listener was added when `visible` turned true; re-render to be sure it is on.
        act(() => result.current.reopen());
        act(() => void row.dispatchEvent(new MouseEvent("click", { bubbles: true })));
        expect(result.current.visible).toBe(true);
        act(() => void document.body.dispatchEvent(new MouseEvent("click", { bubbles: true })));
        expect(result.current.visible).toBe(false);
        bar.remove();
        menuEl.remove();
    });
});

describe("useNoteFilter with tags", () => {
    it("a tag alone makes the filter active, and Escape on a result clears it", () => {
        const { result } = renderHook(() => useNoteFilter());
        expect(result.current.active).toBe(false);
        act(() => result.current.toggleTag(2));
        expect(result.current.active).toBe(true);
        expect(result.current.visible).toBe(true);
        expect(result.current.tagIds).toEqual([2]);
        act(() => result.current.toggleTag(2));
        expect(result.current.active).toBe(false);

        act(() => result.current.toggleTag(1));
        act(() =>
            result.current.onResultsKeyDown({
                key: "Escape",
                stopPropagation: () => {},
            } as React.KeyboardEvent<HTMLElement>)
        );
        expect(result.current.tagIds).toEqual([]);
        expect(result.current.active).toBe(false);
    });
});

describe("filterNotesByTitle with tags", () => {
    const groups = [
        {
            noteType: 1,
            notes: [
                { noteId: 1, title: "Pick the queue", tsUpdated: "2026-01-01" },
                { noteId: 2, title: "Queue sizing", tsUpdated: "2026-03-01" },
                { noteId: 3, title: "Untagged", tsUpdated: "2026-04-01" },
            ],
        },
        { noteType: 2, notes: [{ noteId: 1, title: "Task note", tsUpdated: "2026-02-01" }] },
    ];
    const carried: Record<string, number[]> = { "1:1": [1], "1:2": [2, 3], "2:1": [1] };
    const tagIdsOf = (noteType: number, noteId: number) => carried[`${noteType}:${noteId}`] ?? [];

    it("tags and no words: every note with one of the tags, newest first", () => {
        const { hits, total } = filterNotesByTitle("", groups, 50, { tagIds: [1], tagIdsOf });
        expect(total).toBe(2);
        expect(hits.map((h) => `${h.noteType}:${h.note.noteId}`)).toEqual(["2:1", "1:1"]);
    });

    it("any of the tags", () => {
        const { hits } = filterNotesByTitle("", groups, 50, { tagIds: [1, 3], tagIdsOf });
        expect(hits.map((h) => h.note.noteId).sort()).toEqual([1, 1, 2]);
    });

    it("words and tags narrow together", () => {
        const { hits } = filterNotesByTitle("queue", groups, 50, { tagIds: [3], tagIdsOf });
        expect(hits.map((h) => h.note.title)).toEqual(["Queue sizing"]);
    });

    it("no words and no tags is no filter, as before", () => {
        expect(filterNotesByTitle("", groups, 50, { tagIds: [], tagIdsOf }).total).toBe(0);
        expect(filterNotesByTitle("queue", groups).total).toBe(2);
    });
});
