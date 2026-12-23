/**
 * MIP-1651: the notes lists wait for a team.
 *
 * Signed in but with no team chosen yet (a reload, or a deep link on a notes URL), the lists
 * were requested with `team_id=` (HTTP 400) and the sidebar answered "Couldn't load your notes".
 * Now, with no team: no request is sent, no failure is reported, and the getters answer `false`
 * ("not loaded"), so a change refresh never records a "nothing new" token for a read that did not
 * happen. When a reader asks, the lists are loaded once for the current team.
 */

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadChatNoteMeta } from "../features/notes/chat-notes/services/loadChatNoteMeta";
import { loadSharedNotesMeta } from "../features/notes/common/services/loadSharedNotesMeta";
import { loadFavoriteNotesMeta } from "../features/notes/favorite-notes/services";
import { loadMyNoteFolders } from "../features/notes/my-notes/services/loadMyNoteFolders";
import { loadMyNoteMeta } from "../features/notes/my-notes/services/loadMyNoteMeta";
import { loadRecentNotesMeta } from "../features/notes/recent-notes/services";
import { createEmptyTaskNote } from "../features/notes/task-notes/services/createEmptyTaskNote";
import { loadTaskNoteMeta } from "../features/notes/task-notes/services/loadTaskNoteMeta";
import { loadTeamNoteFolders } from "../features/notes/team-notes/services/loadTeamNoteFolders";
import { loadTeamNotesMeta } from "../features/notes/team-notes/services/loadTeamNotesMeta";
import { NOTE_LIST_RETRY_MS, useNoteManagement } from "../hooks/notes/useNoteManagement";
import { syncStatus } from "../services/syncStatus";
import type { UserProps } from "../types/admin";
import { resetCoalesceInFlight } from "../utils/coalesceInFlight";

vi.mock("../features/notes/task-notes/services/createEmptyTaskNote", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createEmptyTaskNote: vi.fn(async () => null),
}));
vi.mock("../features/notes/my-notes/services/loadMyNoteMeta", () => ({
    loadMyNoteMeta: vi.fn(async () => []),
}));
vi.mock("../features/notes/task-notes/services/loadTaskNoteMeta", () => ({
    loadTaskNoteMeta: vi.fn(async () => []),
}));
vi.mock("../features/notes/chat-notes/services/loadChatNoteMeta", () => ({
    loadChatNoteMeta: vi.fn(async () => []),
}));
vi.mock("../features/notes/common/services/loadSharedNotesMeta", () => ({
    loadSharedNotesMeta: vi.fn(async () => []),
}));
vi.mock("../features/notes/team-notes/services/loadTeamNotesMeta", () => ({
    loadTeamNotesMeta: vi.fn(async () => []),
}));
vi.mock("../features/notes/team-notes/services/loadTeamNoteFolders", () => ({
    loadTeamNoteFolders: vi.fn(async () => []),
}));
vi.mock("../features/notes/my-notes/services/loadMyNoteFolders", () => ({
    loadMyNoteFolders: vi.fn(async () => []),
}));
vi.mock("../features/notes/favorite-notes/services", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/notes/favorite-notes/services")>()),
    loadFavoriteNotesMeta: vi.fn(async () => ({
        personalNotes: [],
        taskNotes: [],
        chatNotes: [],
        folders: [],
    })),
}));
vi.mock("../features/notes/recent-notes/services", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/notes/recent-notes/services")>()),
    loadRecentNotesMeta: vi.fn(async () => ({ personalNotes: [], taskNotes: [], chatNotes: [] })),
}));

const LOADERS = {
    loadMyNoteMeta,
    loadMyNoteFolders,
    loadTaskNoteMeta,
    loadChatNoteMeta,
    loadSharedNotesMeta,
    loadTeamNoteFolders,
    loadTeamNotesMeta,
    loadFavoriteNotesMeta,
    loadRecentNotesMeta,
};
const BOOT_FOUR = [loadMyNoteMeta, loadMyNoteFolders, loadTaskNoteMeta, loadChatNoteMeta];

const user = (teamId: string) => ({ teamId, userId: "user-1" }) as UserProps;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const calls = (fn: unknown) => vi.mocked(fn as () => unknown).mock.calls.length;

beforeEach(() => {
    resetCoalesceInFlight();
    vi.mocked(createEmptyTaskNote).mockClear();
    for (const loader of Object.values(LOADERS)) vi.mocked(loader as () => unknown).mockClear();
    syncStatus.report("notes:favorites", true);
    syncStatus.report("notes:recents", true);
    syncStatus.report("notes:teamFolders", true);
});

const GETTERS = [
    "getMyNoteMeta",
    "getTaskNoteMeta",
    "getChatNoteMeta",
    "getSharedNoteMeta",
    "getTeamNoteFolders",
    "getTeamNoteMeta",
] as const;

describe("with no team chosen yet", () => {
    it.each(GETTERS)("%s sends nothing and answers false (not loaded)", async (getter) => {
        const hook = renderHook(() => useNoteManagement(user(""), "token"));
        await settle();
        let out: unknown;
        await act(async () => {
            out = await hook.result.current[getter]();
        });
        expect(out).toBe(false);
        for (const loader of Object.values(LOADERS)) expect(calls(loader)).toBe(0);
    });

    it("the folder, favorites and recents getters send nothing either", async () => {
        const hook = renderHook(() => useNoteManagement(user(""), "token"));
        await settle();
        await act(async () => {
            await hook.result.current.getMyNoteFolders();
            await hook.result.current.getFavoriteNotesMeta();
            await hook.result.current.getRecentNotesMeta();
        });
        for (const loader of Object.values(LOADERS)) expect(calls(loader)).toBe(0);
    });

    it("reports no failure, so the sidebar does not say it could not load", async () => {
        const hook = renderHook(() => useNoteManagement(user(""), "token"));
        await settle();
        await act(async () => {
            await hook.result.current.getFavoriteNotesMeta();
            await hook.result.current.getRecentNotesMeta();
            await hook.result.current.getTeamNoteFolders();
        });
        expect(syncStatus.getSnapshot().failed).toEqual([]);
    });
});

describe("with a team, nothing changes", () => {
    it("a getter loads and reports as before", async () => {
        const hook = renderHook(() => useNoteManagement(user("team-1"), "token"));
        await settle();
        let out: unknown;
        await act(async () => {
            out = await hook.result.current.getMyNoteMeta();
        });
        expect(out).toBe(true);
        expect(calls(loadMyNoteMeta)).toBe(1);
    });

    it("a real failure with a team is still reported as a failure", async () => {
        vi.mocked(loadFavoriteNotesMeta).mockResolvedValueOnce(undefined as never);
        const hook = renderHook(() => useNoteManagement(user("team-1"), "token"));
        await settle();
        await act(async () => {
            await hook.result.current.getFavoriteNotesMeta();
        });
        expect(syncStatus.getSnapshot().failed).toContain("notes:favorites");
    });

    it("mounting with a team loads nothing by itself (a reader asks)", async () => {
        renderHook(() => useNoteManagement(user("team-1"), "token"));
        await settle();
        for (const loader of BOOT_FOUR) expect(calls(loader)).toBe(0);
    });
});

// The four lists load when a reader asks (`ensureNoteLists`, MIP-2725), not at boot.
describe("ensureNoteLists", () => {
    const SHARED = [loadSharedNotesMeta, loadTeamNoteFolders, loadTeamNotesMeta];
    const mount = (teamId: string) => {
        let current = user(teamId);
        const hook = renderHook(() => useNoteManagement(current, "token"));
        const setTeam = (next: string) => {
            current = user(next);
            hook.rerender();
        };
        const ensure = async (options?: { withShared?: boolean }) => {
            await act(async () => hook.result.current.ensureNoteLists(options));
            await settle();
        };
        return { hook, setTeam, ensure };
    };
    const each = (loaders: unknown[], times: number) => {
        for (const loader of loaders) expect(calls(loader)).toBe(times);
    };

    it("without a team it asks for nothing, and does once there is one", async () => {
        const { hook, setTeam, ensure } = mount("");
        await ensure();
        each([...BOOT_FOUR, ...SHARED], 0);
        expect(hook.result.current.noteListWanted("task")).toBe(false);

        setTeam("team-1");
        await ensure();
        each([...BOOT_FOUR, ...SHARED], 1);
        expect(hook.result.current.noteListWanted("task")).toBe(true);
    });

    it.each([
        ["task", [loadTaskNoteMeta]],
        ["chat", [loadChatNoteMeta]],
        ["shared", [loadMyNoteMeta, loadSharedNotesMeta, loadTeamNotesMeta]],
    ])("a link to a %s note loads its own family only (MIP-2999)", async (kind, expected) => {
        const { hook, ensure } = mount("team-1");
        await act(async () => hook.result.current.ensureLinkedNoteList(kind));
        await settle();
        for (const loader of [...BOOT_FOUR, ...SHARED]) {
            expect(calls(loader)).toBe((expected as unknown[]).includes(loader) ? 1 : 0);
        }
        expect(hook.result.current.noteListWanted("teamFolders")).toBe(false);
        // A later full reader asks for the rest, and not for these again.
        await ensure();
        each([...BOOT_FOUR, ...SHARED], 1);
    });

    it("loads once, however many readers ask", async () => {
        const { hook, ensure } = mount("team-1");
        await act(async () => {
            hook.result.current.ensureNoteLists();
            hook.result.current.ensureNoteLists();
        });
        await settle();
        await ensure();
        each([...BOOT_FOUR, ...SHARED], 1);
    });

    it("leaves the shared and team lists to the notes sidebar when told to", async () => {
        const { ensure } = mount("team-1");
        await ensure({ withShared: false });
        each(BOOT_FOUR, 1);
        each(SHARED, 0);
        await ensure();
        each(BOOT_FOUR, 1);
        each(SHARED, 1);
    });

    it("asks again after a failed load", async () => {
        vi.mocked(loadTaskNoteMeta).mockResolvedValueOnce(undefined as never);
        const { ensure } = mount("team-1");
        await ensure();
        await ensure();
        expect(calls(loadTaskNoteMeta)).toBe(2);
        await ensure();
        expect(calls(loadTaskNoteMeta)).toBe(2);
    });

    it("retries a failed load once, by itself", async () => {
        vi.useFakeTimers();
        try {
            vi.mocked(loadTaskNoteMeta).mockResolvedValue(undefined as never);
            const { hook } = mount("team-1");
            await act(async () => void hook.result.current.ensureNoteLists());
            await act(async () => void (await vi.advanceTimersByTimeAsync(NOTE_LIST_RETRY_MS)));
            expect(calls(loadTaskNoteMeta)).toBe(2);
            await act(
                async () => void (await vi.advanceTimersByTimeAsync(NOTE_LIST_RETRY_MS * 3))
            );
            expect(calls(loadTaskNoteMeta)).toBe(2);
        } finally {
            vi.useRealTimers();
            vi.mocked(loadTaskNoteMeta).mockResolvedValue([] as never);
        }
    });

    describe("openOrCreateTaskNote", () => {
        const note = (noteId: number, taskId: number, parentNoteId: number | null) => ({
            noteId,
            noteType: 2,
            projectId: 3,
            taskId,
            parentNoteId,
            title: `n${noteId}`,
        });
        const open = async (answer: unknown) => {
            vi.mocked(loadTaskNoteMeta).mockResolvedValueOnce(answer as never);
            const { hook } = mount("team-1");
            await act(async () => hook.result.current.openOrCreateTaskNote(3, 9, "T"));
            return hook.result.current.tabsApi.tabs.map((tab) => tab.id);
        };

        it("opens this task's own top note, before any list was loaded", async () => {
            const tabs = await open([note(1, 8, null), note(3, 9, 2), note(2, 9, null)]);
            expect(tabs).toContain("task-2");
            expect(tabs).not.toContain("task-1");
            expect(createEmptyTaskNote).not.toHaveBeenCalled();
        });

        it("makes one only when the server says the task has none", async () => {
            await open([note(1, 8, null)]);
            expect(createEmptyTaskNote).toHaveBeenCalledTimes(1);
        });

        it("does neither when the question could not be asked", async () => {
            const tabs = await open(undefined);
            expect(tabs).toEqual([]);
            expect(createEmptyTaskNote).not.toHaveBeenCalled();
        });
    });

    it("a new note waits for a list load in flight, so the answer cannot drop it", async () => {
        let answer!: (v: unknown) => void;
        vi.mocked(loadTaskNoteMeta).mockImplementationOnce(
            () => new Promise((resolve) => (answer = resolve)) as never
        );
        const { hook } = mount("team-1");
        await act(async () => void hook.result.current.ensureNoteLists({ withShared: false }));
        await act(async () => void hook.result.current.handleCreateNewTaskNote(null, 3, 9));
        expect(createEmptyTaskNote).not.toHaveBeenCalled();
        await act(async () => answer([]));
        await settle();
        expect(createEmptyTaskNote).toHaveBeenCalledTimes(1);
    });

    it("loads again after the lists were emptied, even back on the same team", async () => {
        const { hook, ensure } = mount("team-1");
        await ensure();
        await act(async () => hook.result.current.initializeNoteStates());
        await ensure();
        each([...BOOT_FOUR, ...SHARED], 2);
    });

    it("loads for the team that is current when asked", async () => {
        const { setTeam, ensure } = mount("team-1");
        await ensure();
        setTeam("team-2");
        await ensure();
        each(BOOT_FOUR, 2);
        expect(vi.mocked(loadTaskNoteMeta).mock.calls[1][0].teamId).toBe("team-2");
    });
});
