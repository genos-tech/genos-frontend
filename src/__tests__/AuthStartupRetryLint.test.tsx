import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../context/authState";

const refreshSession = vi.fn();
vi.mock("../services/refreshSession", () => ({
    refreshSession: (...args: unknown[]) => refreshSession(...args),
}));
vi.mock("../db/services/note.service", () => ({
    NoteService: class {
        getAllPersonalNotes = async () => [];
        getAllChatNotes = async () => [];
        getAllTaskNotes = async () => [];
    },
}));
vi.mock("../db/services/task.service", () => ({
    TaskService: class {
        getAllTasks = async () => [];
    },
}));
vi.mock("../db/utils/database", () => ({ DatabaseUtils: { sweepOrphanYjsDatabases: vi.fn() } }));
vi.mock("../services/analytics", () => ({ analytics: { reset: vi.fn() } }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue({}),
    purgeStoredPrivateProfile: vi.fn(),
}));
vi.mock("../utils/editorDraftStorage", () => ({ clearAllEditorDrafts: vi.fn() }));

let seen: string | null = null;
const Probe = () => {
    seen = useAuth().accessToken;
    return null;
};

describe("start-up refresh retry keeps its backoff schedule", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        refreshSession.mockReset();
        seen = null;
        window.history.pushState({}, "", "/chat");
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("tries again on the backoff schedule while the network is down, then signs in", async () => {
        const times: number[] = [];
        const start = Date.now();
        refreshSession.mockImplementation(async () => {
            times.push(Date.now() - start);
            return times.length < 4 ? { kind: "transient" } : { kind: "ok", access: "tok" };
        });
        render(
            <AuthProvider>
                <Probe />
            </AuthProvider>
        );
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
        });
        expect(times).toEqual([0, 2_000, 7_000, 17_000]);
        expect(seen).toBe("tok");
    });
});
