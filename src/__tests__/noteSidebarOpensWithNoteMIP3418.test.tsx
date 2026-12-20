/**
 * The sidebar section (My Notes, Shared with me, Team Notes, Task Notes, Chat Notes) and the folders
 * that hold a note open when that note comes on screen (MIP-3418).
 *
 * My Notes, Task Notes and Chat Notes compared `currentNoteType` with their own type, and the sidebar
 * had stopped handing them that value (MIP-2379), so they never opened: a task note opened from
 * Favorites was nowhere to be seen under Workspaces. Nor is the type enough: a header click sets it
 * too, so the next note of the same kind changes nothing.
 */

import { ReactNode, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GroupedNoteSection } from "../features/notes/common/components/GroupedNoteSection";
import { NoteTypeSection } from "../features/notes/common/components/NoteTypeSection";
import {
    ActiveNoteTabContext,
    ActiveNoteTabRefContext,
    NoteOpenTickContext,
    type ActiveNoteTab,
} from "../features/notes/common/context/ActiveNoteTabContext";
import { sectionOfTab } from "../features/notes/common/utils/openNote";

type Tab = NonNullable<ActiveNoteTab>;
const task = (noteId: number): Tab => ({ kind: "task", noteId });
const my = (noteId: number, bucket?: Tab["bucket"]): Tab => ({ kind: "my", noteId, bucket });

const TITLES = { 1: "My Notes", 4: "Shared", 8: "Team", 2: "Task Notes", 3: "Chat" } as const;
const GUEST_NOTE = 80;
const OLD_SHARED_TAB = 40;
const sectionOf = (tab: Tab) =>
    sectionOfTab(tab, {
        isShared: (id) => id === OLD_SHARED_TAB,
        isInGuestFolder: (id) => id === GUEST_NOTE,
    });

let open: (tab: Tab) => void = () => {};
let switchTo: (tab: Tab) => void = () => {};

/** The five sections. `open` opens a note (also the one
 *  that is open already), `switchTo` picks another tab. */
const Page = ({ children }: { children?: ReactNode }) => {
    const [tab, setTab] = useState<ActiveNoteTab>(null);
    const [tick, setTick] = useState(0);
    switchTo = setTab;
    open = (next) => {
        switchTo(next);
        setTick((n) => n + 1);
    };
    return (
        <CssVarsProvider>
            <ActiveNoteTabContext.Provider value={tab}>
                <NoteOpenTickContext.Provider value={tick}>
                    {Object.entries(TITLES).map(([noteType, title]) => (
                        <NoteTypeSection
                            key={noteType}
                            icon={null}
                            noteType={Number(noteType)}
                            sectionOf={sectionOf}
                            title={title}
                            useNM={{ setCurrentNoteType: () => {} }}
                        >
                            {noteType === "2" ? children : null}
                        </NoteTypeSection>
                    ))}
                </NoteOpenTickContext.Provider>
            </ActiveNoteTabContext.Provider>
        </CssVarsProvider>
    );
};

const header = (title: string) => screen.getByText(title).closest("[aria-expanded]")!;
const isOpen = (title: string) => header(title).getAttribute("aria-expanded") === "true";
const click = (title: string) => fireEvent.click(screen.getByText(title));
const opened = () => Object.values(TITLES).filter(isOpen);

describe("a workspace section", () => {
    it("opens for a note opened right after the section was folded", () => {
        render(<Page />);
        act(() => open(my(1)));
        click("Task Notes");
        click("Task Notes");
        expect(isOpen("Task Notes")).toBe(false);

        act(() => open(task(7)));
        expect(isOpen("Task Notes")).toBe(true);
    });

    it("opens for another note of the same kind", () => {
        render(<Page />);
        act(() => open(task(7)));
        click("Task Notes");
        expect(isOpen("Task Notes")).toBe(false);

        act(() => open(task(8)));
        expect(isOpen("Task Notes")).toBe(true);
    });

    it("opens for the note that is open already, when it is opened again", () => {
        render(<Page />);
        act(() => open(task(7)));
        click("Task Notes");
        act(() => open(task(7)));
        expect(isOpen("Task Notes")).toBe(true);
    });

    it("opens when its note's tab is picked", () => {
        render(<Page />);
        act(() => open(task(7)));
        act(() => open(my(1)));
        click("Task Notes");
        expect(isOpen("Task Notes")).toBe(false);
        act(() => switchTo(task(7)));
        expect(isOpen("Task Notes")).toBe(true);
    });

    it("stays folded while the same note stays open, and folds with one click", () => {
        render(<Page />);
        act(() => open(task(7)));
        act(() => open(my(1)));
        click("Task Notes");
        expect(isOpen("Task Notes")).toBe(false);
        click("My Notes");
        expect(isOpen("My Notes")).toBe(false);
    });

    it.each([
        ["My Notes", my(1)],
        ["My Notes", my(1, "my")],
        ["Shared", my(1, "shared")],
        ["Shared", my(OLD_SHARED_TAB)],
        ["Team", my(1, "team")],
        // Its row is under Shared, though the note is a team note.
        ["Shared", my(GUEST_NOTE, "team")],
        ["Task Notes", task(1)],
        ["Chat", { kind: "chat", noteId: 1 } as Tab],
    ])("%s is the only one that opens for %o", (title, tab) => {
        render(<Page />);
        expect(opened()).toEqual([]);
        act(() => open(tab));
        expect(opened()).toEqual([title]);
    });
});

describe("a section that mounts with its note already open", () => {
    it("starts open, with no frame closed in between", () => {
        const ref = { current: task(7) as ActiveNoteTab };
        const states: (string | null)[] = [];
        const Watch = () => {
            // What the first paint shows: the header's state in the very first render.
            return (
                <CssVarsProvider>
                    <ActiveNoteTabRefContext.Provider value={ref}>
                        <NoteTypeSection
                            icon={null}
                            noteType={2}
                            title="Task Notes"
                            useNM={{ setCurrentNoteType: () => {} }}
                        >
                            {null}
                        </NoteTypeSection>
                    </ActiveNoteTabRefContext.Provider>
                </CssVarsProvider>
            );
        };
        const { container } = render(<Watch />);
        states.push(container.querySelector("[aria-expanded]")!.getAttribute("aria-expanded"));
        expect(states).toEqual(["true"]);
    });
});

describe("a folder inside a section", () => {
    it("opens again for another of its notes, and only for its own", () => {
        render(
            <Page>
                {[
                    ["Folder A", [7, 8]],
                    ["Folder B", [9]],
                ].map(([label, ids]) => (
                    <GroupedNoteSection
                        key={label as string}
                        groupKey={label as string}
                        groupLabel={label as string}
                        holdsTab={(tab) =>
                            tab.kind === "task" && (ids as number[]).includes(tab.noteId)
                        }
                    >
                        <div>rows</div>
                    </GroupedNoteSection>
                ))}
            </Page>
        );
        act(() => open(task(7)));
        expect(isOpen("Folder A")).toBe(true);
        expect(isOpen("Folder B")).toBe(false);
        click("Folder A");

        // Another note, elsewhere: what was folded stays folded.
        act(() => open(task(9)));
        expect(isOpen("Folder A")).toBe(false);
        expect(isOpen("Folder B")).toBe(true);

        act(() => open(task(7)));
        click("Folder A");
        act(() => open(task(8)));
        expect(isOpen("Folder A")).toBe(true);
    });
});
