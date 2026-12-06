/**
 * Sub-notes are drawn inside their parent's draggable row, so grabbing one used to move the parent
 * and everything under it (MIP-2911). The real drag library is used: it calls `preventDefault` on
 * the press (or the lift key) when it takes a drag, and leaves the event alone otherwise.
 */

import { List } from "@mui/joy";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { NoteSidebarRowNM } from "../features/notes/common/components/noteSidebarSlices";
import { NoteTreeRenderer } from "../features/notes/common/components/NoteTreeRenderer";
import {
    DraggableNoteRow,
    DroppableNoteList,
    SidebarDndKind,
    SidebarDndProvider,
} from "../features/notes/common/dnd/sidebarNoteDnd";
import type { MyNoteMetaTreeNode } from "../features/notes/common/types/noteTypes";

const useNM = {
    isNodeExpanded: () => true,
    isNoteFavorited: () => false,
    toggleFavoriteNote: () => undefined,
} as unknown as NoteSidebarRowNM;

const leaf = (noteId: number, title: string, children: MyNoteMetaTreeNode[] = []) =>
    ({ noteType: 1, noteId, title, children }) as MyNoteMetaTreeNode;

const TREE = leaf(1, "Parent", [leaf(2, "Child", [leaf(3, "Grandchild")])]);

const renderRow = (kind: SidebarDndKind) =>
    render(
        <CssVarsProvider>
            <SidebarDndProvider onMove={() => undefined}>
                <DroppableNoteList containerId="root" kind={kind}>
                    <DraggableNoteRow index={0} kind={kind} noteId={1}>
                        <List>
                            <NoteTreeRenderer
                                createChildNoteList={() => null}
                                currentChain={[]}
                                node={TREE}
                                noteType={kind}
                                useNM={useNM}
                            />
                        </List>
                    </DraggableNoteRow>
                </DroppableNoteList>
            </SidebarDndProvider>
        </CssVarsProvider>
    );

/** True when the library took the event to start a drag. */
const startsDrag = (title: string, how: "mouse" | "keyboard") => {
    const target = screen.getByText(title);
    if (how === "mouse") {
        const taken = !fireEvent.mouseDown(target, { button: 0 });
        fireEvent.mouseUp(target, { button: 0 });
        return taken;
    }
    const taken = !fireEvent.keyDown(target, { keyCode: 32, key: " " });
    if (taken) fireEvent.keyDown(window, { keyCode: 27, key: "Escape" });
    return taken;
};

describe("sidebar note drag", () => {
    // My notes, task notes and chat notes: every draggable kind.
    it.each([1, 2, 3] as SidebarDndKind[])("starts from the top-level row only (%i)", (kind) => {
        renderRow(kind);
        for (const how of ["mouse", "keyboard"] as const) {
            expect(startsDrag("Parent", how)).toBe(true);
            expect(startsDrag("Child", how)).toBe(false);
            expect(startsDrag("Grandchild", how)).toBe(false);
        }
    });
});
