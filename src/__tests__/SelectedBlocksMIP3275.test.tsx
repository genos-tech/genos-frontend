/**
 * "Ask Genos about the selected text" edits only the selected blocks (MIP-3275, genos-api
 * AGENT_INAPP_NOTE_BLOCK_TOOL): the selection carries the ids of the note blocks it covers, and the
 * approval card of `edit_note_block` shows the old words beside the new ones.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ApprovalCard } from "../features/agentQA/ApprovalCard";
import {
    cleanBlockIds,
    makeAskSelection,
    SELECTED_BLOCKS_MAX,
    toWireSelection,
} from "../features/agentQA/askSelection";
import type { AgentMentionRef } from "../features/agentQA/mentions/types";
import { NOTE_SIDEBAR_TOOLS } from "../features/agentQA/noteWriteTools";
import type { PendingApprovalPayload } from "../services/agentApi";

const NOTE: AgentMentionRef = { kind: "note", noteType: 1, noteId: 7, label: "Plan" };
const TASK: AgentMentionRef = { kind: "task", taskId: 5, label: "Task" } as AgentMentionRef;

describe("the selection's block ids", () => {
    it("rides with a note source as selected_blocks, in order, without repeats", () => {
        const sel = makeAskSelection("hello", NOTE, ["b1", "b2", "b1"]);
        expect(sel?.blocks).toEqual(["b1", "b2"]);
        const wire = toWireSelection(sel);
        expect(wire.selected_text).toBe("hello");
        expect(wire.selected_blocks).toEqual(["b1", "b2"]);
        expect(wire.selected_from).toBeTruthy();
    });

    it("is absent without ids, without a source and for a source that is not a note", () => {
        expect(
            toWireSelection(makeAskSelection("hello", NOTE, [])).selected_blocks
        ).toBeUndefined();
        expect(
            toWireSelection(makeAskSelection("hello", null, ["b1"])).selected_blocks
        ).toBeUndefined();
        expect(makeAskSelection("hello", TASK, ["b1"])?.blocks).toBeUndefined();
    });

    it("keeps at most the number the server keeps", () => {
        const many = Array.from({ length: 50 }, (_, i) => `b${i}`);
        expect(cleanBlockIds(many)).toHaveLength(SELECTED_BLOCKS_MAX);
        expect(cleanBlockIds(["", "x"])).toEqual(["x"]);
    });
});

const renderCard = (args: Record<string, unknown>) => {
    const pending: PendingApprovalPayload = {
        step: 1,
        tool_name: "edit_note_block",
        arguments: args,
        approval_token: "tok",
        run_id: "run",
    };
    return render(
        <CssVarsProvider>
            <ApprovalCard
                approveLabel="Approve"
                pending={pending}
                rejectLabel="Reject"
                titleText="Approval required"
                onApprove={vi.fn()}
                onReject={vi.fn()}
            />
        </CssVarsProvider>
    );
};

describe("the edit_note_block approval card", () => {
    it("shows the old words and the new words side by side", () => {
        renderCard({
            note_id: 7,
            note_type: "personal",
            note_title: "Plan",
            block_id: "b1",
            op: "replace",
            content_text: "Shorter words.",
            block_old_text: "A much longer sentence than it needs to be.",
        });
        expect(screen.getByText("Change part of Plan")).toBeTruthy();
        expect(screen.getByText("Before")).toBeTruthy();
        expect(screen.getByText("After")).toBeTruthy();
        expect(screen.getByText("A much longer sentence than it needs to be.")).toBeTruthy();
        expect(screen.getByText("Shorter words.")).toBeTruthy();
    });

    it("shows the new words alone when the old text is not known", () => {
        renderCard({
            note_id: 7,
            note_type: "personal",
            block_id: "b1",
            op: "replace",
            content_text: "Shorter words.",
        });
        expect(screen.queryByText("Before")).toBeNull();
        expect(screen.getByText("After")).toBeTruthy();
    });

    it("an insert shows only what is added, a delete only what goes", () => {
        const { unmount } = renderCard({
            note_id: 7,
            note_title: "Plan",
            block_id: "b1",
            op: "insert_after",
            content_text: "New line",
            block_old_text: "Anchor",
        });
        expect(screen.getByText("Add to Plan")).toBeTruthy();
        expect(screen.queryByText("Before")).toBeNull();
        unmount();
        renderCard({
            note_id: 7,
            note_title: "Plan",
            block_id: "b1",
            op: "delete",
            block_old_text: "Gone soon",
        });
        expect(screen.getByText("Remove from Plan")).toBeTruthy();
        expect(screen.getByText("Gone soon")).toBeTruthy();
        expect(screen.queryByText("After")).toBeNull();
    });

    it("refreshes the notes sidebar after approval", () => {
        expect(NOTE_SIDEBAR_TOOLS.has("edit_note_block")).toBe(true);
    });
});
