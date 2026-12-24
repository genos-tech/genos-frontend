/**
 * Report a comment inside a note or a task's text (MIP-3631). BlockNote draws that menu itself; our
 * patch of it asks the components context for one more item.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useComponentsContext } from "@blocknote/react";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsWithMentions } from "../components/editors/sub/CommentEditorWithMentions";
import { closeReport, useReportTarget } from "../features/safety/reportStore";
import { setSafetySwitch } from "./helpers/safetySwitch";

const shown = vi.hoisted(() => ({ comment: {} as Record<string, unknown> }));
vi.mock("../components/editors/sub/useCommentAuthor", () => ({
    useCommentAuthor: (id: string) => ({ id, username: "Viktor Hale", avatarUrl: "" }),
}));
// The thread card needs a live editor. In its place: only the item it would draw.
vi.mock("@blocknote/react", async (original) => {
    const Card = () => {
        const comments = useComponentsContext()!.Comments as unknown as {
            useGenosMenuItem: (c: unknown) => { label: string; onClick: () => void } | undefined;
        };
        const item = comments.useGenosMenuItem(shown.comment);
        return item ? <button onClick={item.onClick}>{item.label}</button> : <p>nothing</p>;
    };
    return {
        ...(await original<object>()),
        FloatingComposerController: () => null,
        FloatingThreadController: Card,
        useExtension: () => ({ userStore: { loadUsers: async () => {} } }),
        useThreads: () => new Map(),
    };
});

const body = [{ type: "paragraph", content: [{ type: "text", text: "You are useless" }] }];
const Target = () => <output>{JSON.stringify(useReportTarget())}</output>;

const renderCard = (
    over: Record<string, unknown>,
    host: Parameters<typeof CommentsWithMentions>[0]["host"] = {
        kind: "note",
        noteType: 3,
        noteId: 9,
    }
) => {
    shown.comment = {
        id: "c1",
        userId: "u-2",
        createdAt: new Date("2026-12-24T09:32:00Z"),
        body,
        ...over,
    };
    render(
        <CssVarsProvider>
            <CommentsWithMentions
                host={host}
                myselfUserId="u-1"
                teamMemberProfiles={{}}
                teamMembers={[]}
            />
            <Target />
        </CssVarsProvider>
    );
};

afterEach(() => {
    cleanup();
    closeReport();
    vi.restoreAllMocks();
});

describe("a comment inside a document", () => {
    it.each([
        [
            { kind: "note", noteType: 3, noteId: 9 } as const,
            { kind: "note_comment", noteType: 3, noteId: 9, commentId: "c1" },
        ],
        [
            { kind: "task", taskId: 42 } as const,
            { kind: "task_body_comment", taskId: 42, commentId: "c1" },
        ],
    ])("is reported by its document and its id (%o)", (host, item) => {
        setSafetySwitch(true);
        renderCard({}, host);
        fireEvent.click(screen.getByRole("button", { name: "Report comment…" }));
        expect(JSON.parse(screen.getByRole("status").textContent!)).toMatchObject({
            subject: "comment",
            item,
            person: { userId: "u-2", userName: "Viktor Hale" },
        });
    });

    it.each([
        ["with the switch off", false, {}],
        ["on the reader's own", true, { userId: "u-1" }],
        ["on a deleted one", true, { body: undefined }],
    ])("has no such item %s", (_name, on, over) => {
        setSafetySwitch(on);
        renderCard(over);
        expect(screen.getByText("nothing")).toBeTruthy();
    });

    it("is asked for by our patch of the comment menu", () => {
        const dist = readFileSync(
            resolve("node_modules/@blocknote/react/dist/blocknote-react.js"),
            "utf8"
        );
        expect(dist).toContain("Comments.useGenosMenuItem?.(");
        expect(dist).toContain('"genos-item"');
    });
});
