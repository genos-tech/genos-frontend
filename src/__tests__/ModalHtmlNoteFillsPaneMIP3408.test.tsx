// MIP-3408: an HTML note opened in the preview modal fills the room under the modal's header, so the
// page's own scrollbar reaches its end. Sized from the screen, its last part sat below the modal's
// edge. Any other note still scrolls with the whole pane. (jsdom lays nothing out: the sizes were
// measured in Chrome, see the pull request.)
import "fake-indexeddb/auto";

import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModalNoteView } from "../components/modals/views/ModalNoteView";
import { loadSpecificNote } from "../features/notes/common/services/loadSpecificNote";

vi.mock("../features/notes/common/services/loadSpecificNote", () => ({
    loadSpecificNote: vi.fn(),
}));

const panel = vi.hoisted(() => ({ fillHeight }: { fillHeight?: boolean }) => (
    <div data-fill={String(fillHeight === true)} data-testid="panel" />
));
vi.mock("../features/notes/my-notes/components/MyNoteMain", () => ({ MyNoteMain: () => null }));
vi.mock("../features/notes/task-notes/components/TaskNoteMain", () => ({
    TaskNoteMain: () => null,
}));
vi.mock("../features/notes/chat-notes/components/ChatNoteMain", () => ({
    ChatNoteMain: () => null,
}));
vi.mock("../features/notes/my-notes/components/MyNoteEditorPanel", () => ({
    MyNoteEditorPanel: panel,
}));
vi.mock("../features/notes/task-notes/components/TaskNoteEditorPanel", () => ({
    TaskNoteEditorPanel: panel,
}));
vi.mock("../features/notes/chat-notes/components/ChatNoteEditorPanel", () => ({
    ChatNoteEditorPanel: panel,
}));

type Props = React.ComponentProps<typeof ModalNoteView>;

const open = async (target: object, bodyFormat: string) => {
    vi.mocked(loadSpecificNote).mockResolvedValue({
        noteId: 7,
        title: "A note",
        bodyFormat,
    } as never);
    render(
        <CssVarsProvider>
            <ModalNoteView
                {...({
                    onClose: vi.fn(),
                    accessToken: "token",
                    myself: { teamId: "team-1", userId: "u1" },
                    setMyself: vi.fn(),
                    socket: { emit: vi.fn() },
                    useTEM: {},
                    useUISM: {},
                    useCM: {},
                    useTM: {},
                    usePM: {},
                    useNM: {
                        myNoteMeta: [],
                        taskNoteMeta: [],
                        chatNoteMeta: [],
                        recordNoteOpen: vi.fn(),
                    },
                    hostZIndex: 10020,
                    target,
                } as unknown as Props)}
            />
        </CssVarsProvider>
    );
    const body = await screen.findByTestId("panel");
    return { fill: body.dataset.fill, pane: getComputedStyle(body.parentElement as HTMLElement) };
};

const TARGETS: [string, object][] = [
    ["my", { kind: "myNote", noteId: 7 }],
    ["task", { kind: "taskNote", projectId: 1, taskId: 2, noteId: 7 }],
    ["chat", { kind: "chatNote", chatType: 1, chatId: 1, threadId: 0, noteId: 7 }],
];

describe("a note in the preview modal (MIP-3408)", () => {
    beforeEach(() => vi.mocked(loadSpecificNote).mockReset());

    it.each(TARGETS)("a %s note that is an HTML page fills the pane", async (_name, target) => {
        const { fill, pane } = await open(target, "html");
        expect(fill).toBe("true");
        expect(pane.display).toBe("flex");
        expect(pane.flexDirection).toBe("column");
        expect(pane.overflow).toBe("hidden");
    });

    it.each(TARGETS)("any other %s note scrolls with the pane", async (_name, target) => {
        const { fill, pane } = await open(target, "blocknote");
        expect(fill).toBe("false");
        expect(pane.overflow).toBe("auto");
    });
});
