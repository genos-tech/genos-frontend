/**
 * MIP-2840: with a task open, a token renewal sends no request again; the loads
 * use the newest token when they next run.
 */
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useTaskActivities } from "../features/tasks/hooks/useTaskActivities";
import { useTaskDeliveries } from "../features/tasks/hooks/useTaskDeliveries";
import { useNoteData } from "../hooks/notes/useNoteData";
import type { NoteTab } from "../hooks/notes/useNoteTabs";
import type { UserProps } from "../types/admin";

const auth = vi.hoisted(() => ({ accessToken: "" }));
const loadTaskActivities = vi.hoisted(() => vi.fn(async () => []));
const loadTaskDeliveries = vi.hoisted(() => vi.fn(async () => []));
const loadSpecificNote = vi.hoisted(() => vi.fn(async () => ({ error: "not_found" })));
vi.mock("../context/authState", () => ({ useAuth: () => auth }));
vi.mock("../features/tasks/services/loadTaskActivities", () => ({ loadTaskActivities }));
vi.mock("../features/tasks/services/loadTaskDeliveries", () => ({ loadTaskDeliveries }));
vi.mock("../features/notes/common/services/loadSpecificNote", () => ({ loadSpecificNote }));
vi.mock("../db/services/note.service", () => ({
    NoteService: class {
        getPersonalNote = async () => undefined;
    },
}));

const jwt = (n: number) => `h.${btoa(JSON.stringify({ user_id: "u1", exp: 2e9 + n }))}.s`;
const myself = { userId: "u1", teamId: "t1" } as UserProps;
const tab = { id: "my-5", kind: "my", noteId: 5 } as unknown as NoteTab;

beforeEach(() => {
    vi.clearAllMocks();
    auth.accessToken = jwt(1);
});
afterEach(cleanup);

describe("a token renewal reloads nothing on an open task or note", () => {
    it("task activity and deliveries", async () => {
        const view = renderHook(
            ({ id }: { id: number }) => {
                useTaskActivities(myself, id);
                useTaskDeliveries(myself, id);
            },
            { initialProps: { id: 7 } }
        );
        await waitFor(() => expect(loadTaskDeliveries).toHaveBeenCalledTimes(1));
        expect(loadTaskActivities).toHaveBeenCalledTimes(1);

        auth.accessToken = jwt(2);
        view.rerender({ id: 7 });
        expect(loadTaskActivities).toHaveBeenCalledTimes(1);
        expect(loadTaskDeliveries).toHaveBeenCalledTimes(1);

        view.rerender({ id: 8 });
        await waitFor(() => expect(loadTaskDeliveries).toHaveBeenCalledTimes(2));
        expect(loadTaskActivities).toHaveBeenLastCalledWith(myself, 8, jwt(2));
    });

    it("the open note", async () => {
        const view = renderHook(({ token }) => useNoteData(tab, { myself, accessToken: token }), {
            initialProps: { token: jwt(1) },
        });
        await waitFor(() => expect(view.result.current.notFound).toBe(true));
        view.rerender({ token: jwt(2) });
        expect(view.result.current.isLoading).toBe(false);
        expect(loadSpecificNote).toHaveBeenCalledTimes(1);
    });
});
