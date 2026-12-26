/**
 * A box's text is stored for the draft it belongs to when the box moves to another draft, goes
 * away, or the page goes, also inside the draft's save delay (MIP-3978). The BlockNote seam is
 * described in `helpers_composerHarness.tsx`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BnChatEditor } from "../components/editors/bnChatEditor";
import { BnTaskCommentEditor } from "../components/editors/bnTaskCommentEditor";
import { BnThreadEditor } from "../components/editors/bnThreadEditor";
import { sendChatMessage } from "../features/chat/services/sendChatMessage";
import { channelService } from "../services/channel/channelService";
import { clearAllEditorDrafts } from "../utils/editorDraftStorage";
import { harness, lastEditor, pressChord, typeInto } from "./helpers_composerHarness";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("@mui/joy/styles", async (original) => ({
    ...(await original<typeof import("@mui/joy/styles")>()),
    useColorScheme: () => ({ mode: "light" }),
}));
vi.mock("@blocknote/mantine", async () =>
    (await import("./helpers_composerHarness")).blockNoteMantineMock()
);
vi.mock("../components/editors/genos/useGenosEditor", async () =>
    (await import("./helpers_composerHarness")).useGenosEditorMock()
);
vi.mock("../components/editors/genos/genosSchema", () => ({ useGenosSchema: () => ({}) }));
vi.mock("../components/editors/genos/GenosSuggestionMenus", () => ({
    GenosSuggestionMenus: () => null,
}));
vi.mock("../components/editors/genos/GenosToolbars", async () =>
    (await import("./helpers_composerHarness")).genosToolbarsMock()
);
vi.mock("../components/editors/blockNoteI18n", () => ({ useBlockNoteDictionary: () => ({}) }));
vi.mock("../components/editors/sub/EditorSendButton", async () =>
    (await import("./helpers_composerHarness")).sendButtonMock()
);
vi.mock("../components/ui/feedback/FileUploadProgress", async () =>
    (await import("./helpers_composerHarness")).uploadChromeMock()
);
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/gif/GifPicker", () => ({ GifPicker: () => null }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: [] }),
}));
vi.mock("../hooks/common/UrlLinkModalContext", () => ({ useUrlLinkModal: () => null }));
vi.mock("../hooks/common/useAnchorClickIntercept", () => ({ useAnchorClickIntercept: () => {} }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../services/uploadLimit", () => ({
    resolveUploadLimitBytes: vi.fn(async () => 1024),
    invalidateUploadLimit: vi.fn(),
}));
vi.mock("../features/chat/services/sendChatMessage", () => ({ sendChatMessage: vi.fn() }));
vi.mock("../features/tasks/services/taskEvents", () => ({ emitTaskTouched: vi.fn() }));
vi.mock("../services/requestErrorNotifier", () => ({
    emitRequestError: vi.fn(),
    notifyActionError: vi.fn(),
}));

const flush = () =>
    act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
    });
const stored = (key: string) => localStorage.getItem(`genos-editor-draft:v1:${key}`) ?? "";
const boxText = () => JSON.stringify(lastEditor().document);
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

const common = {
    myself: { userId: "u1", userName: "Me", userEmail: "me@x.io", avatarImgPath: "" },
    setMyself: vi.fn(),
    socket: { emit: vi.fn() },
    useTEM: { teamMembers: [], teamMemberProfiles: [] },
    useCM: { isSubChatVisible: false },
    useUISM: {},
    useTM: { setIsTaskCommentUpdated: vi.fn() },
    setCurrentChat: vi.fn(),
    setCurrentThreadChat: vi.fn(),
    numEditorLines: 1,
    setNumEditorLines: vi.fn(),
    clearPendingFiles: vi.fn(),
} as any;

const boxes = [
    {
        name: "chat",
        box: (n: number) => <BnChatEditor {...common} chat={{ chatId: `c${n}`, chatType: 1 }} />,
        key: (n: number) => `chat:1:c${n}`,
    },
    {
        name: "thread",
        box: (n: number) => (
            <BnThreadEditor {...common} thread={{ chatId: "c", chatType: 1, threadId: `t${n}` }} />
        ),
        key: (n: number) => `thread:1:c:t${n}`,
    },
    {
        name: "task comment",
        box: (n: number) => (
            <BnTaskCommentEditor
                {...common}
                setTaskCommentLines={vi.fn()}
                setTaskComments={vi.fn()}
                task={{ id: n, project: { projectId: 7, projectName: "P" } }}
                taskCommentLines={0}
                taskComments={[]}
                uploadChannelId="pm"
            />
        ),
        key: (n: number) => `task-comment:${n}`,
    },
];

beforeEach(() => {
    harness.reset();
    localStorage.clear();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(channelService, "send").mockResolvedValue({ id: "m-1" } as any);
    vi.mocked(sendChatMessage).mockResolvedValue(true);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe.each(boxes)("$name box: text typed inside the save delay", ({ box, key }) => {
    it("is in its own draft after a switch, and only there", () => {
        const view = render(box(1));
        typeInto("hel");
        wait(400);
        typeInto("hello there");
        wait(100);
        view.rerender(box(2));

        expect(stored(key(1))).toContain("hello there");
        expect(stored(key(2))).toBe("");
        expect(boxText()).not.toContain("hello");
        wait(1000);
        expect(stored(key(2))).toBe("");

        view.rerender(box(1));
        expect(boxText()).toContain("hello there");
    });

    it("keeps each draft's own text through quick switches", () => {
        const view = render(box(1));
        typeInto("first");
        view.rerender(box(2));
        typeInto("second");
        view.rerender(box(1));
        wait(1000);

        expect(stored(key(1))).toContain("first");
        expect(stored(key(1))).not.toContain("second");
        expect(stored(key(2))).toContain("second");
        expect(stored(key(2))).not.toContain("first");
    });

    it("removes the draft of a box emptied just before the switch", () => {
        const view = render(box(1));
        typeInto("gone soon");
        wait(400);
        typeInto("");
        view.rerender(box(2));

        expect(stored(key(1))).toBe("");
    });

    it("is stored when the box goes away", () => {
        const view = render(box(1));
        typeInto("closing");
        view.unmount();

        expect(stored(key(1))).toContain("closing");
    });

    it("is stored when the page is closed or reloaded", () => {
        render(box(1));
        typeInto("reloading");
        act(() => void window.dispatchEvent(new Event("pagehide")));

        expect(stored(key(1))).toContain("reloading");
    });

    it("is not stored once the drafts were cleared", () => {
        const view = render(box(1));
        typeInto("private");
        clearAllEditorDrafts();
        act(() => void window.dispatchEvent(new Event("pagehide")));
        view.unmount();
        wait(1000);

        expect(stored(key(1))).toBe("");
    });

    it("does not come back once sent", async () => {
        const view = render(box(1));
        typeInto("on its way");
        await pressChord({ metaKey: true });
        view.rerender(box(2));
        await flush();
        act(() => void window.dispatchEvent(new Event("pagehide")));
        view.rerender(box(1));
        wait(1000);

        expect(stored(key(1))).toBe("");
        expect(boxText()).not.toContain("on its way");
    });
});
