import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMentionGroups } from "../hooks/common/useMentionGroups";
import { useTeamEmoji } from "../hooks/common/useTeamEmoji";
import { useTokenSession } from "../hooks/common/useTokenSession";
import { useSprintMilestoneManagement } from "../hooks/tasks/useSprintMilestoneManagement";
import { useTodoGroups } from "../hooks/useTodoGroups";
import { accessTokenSessionKey } from "../services/accessTokenExpiry";
import { runtimeConfigService } from "../services/runtimeConfig/runtimeConfigService";
import { useRuntimeConfigBootstrap } from "../services/runtimeConfig/useRuntimeConfig";
import { UserProps } from "../types/admin";

const loadTodoGroups = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../features/chat/components/todo/services/loadTodoGroups", () => ({ loadTodoGroups }));
const listMentionGroups = vi.hoisted(() => vi.fn(async () => []));
const listTeamEmoji = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/mentionGroupsApi", async (load) => ({
    ...(await load<object>()),
    listMentionGroups,
}));
vi.mock("../services/teamEmojiApi", async (load) => ({
    ...(await load<object>()),
    listTeamEmoji,
}));

/** A readable access token for `userId`; `n` makes each renewal a different string. */
const jwt = (userId: string, n: number) =>
    `h.${btoa(JSON.stringify({ user_id: userId, exp: 2_000_000_000 + n }))}.s`;
const me = (userId: string, teamId: string) => ({ userId, teamId }) as UserProps;

type Props = { token: string | null; teamId: string };
const A1 = { token: jwt("a", 1), teamId: "t1" };
const A2 = { token: jwt("a", 2), teamId: "t1" };
const B = { token: jwt("b", 1), teamId: "t1" };
const A2_TEAM2 = { token: jwt("a", 2), teamId: "t2" };

describe("a token renewal re-runs no load (MIP-2780)", () => {
    beforeEach(() => vi.clearAllMocks());

    it("names the session by user, not by token", () => {
        expect(accessTokenSessionKey(A1.token)).toBe(accessTokenSessionKey(A2.token));
        expect(accessTokenSessionKey(A1.token)).not.toBe(accessTokenSessionKey(B.token));
        expect(accessTokenSessionKey(null)).toBeNull();
        expect(accessTokenSessionKey("opaque-1")).not.toBe(accessTokenSessionKey("opaque-2"));
    });

    it("hands out the latest token through one stable getter", () => {
        const view = renderHook(({ token }) => useTokenSession(token), { initialProps: A1 });
        const { getToken } = view.result.current;
        view.rerender(A2);
        expect(view.result.current.getToken).toBe(getToken);
        expect(getToken()).toBe(A2.token);
    });

    it.each([
        ["mention groups", useMentionGroups, listMentionGroups],
        ["team emoji", useTeamEmoji, listTeamEmoji],
    ])("%s: loads again for a user or team change only", async (_name, useIt, load) => {
        const view = renderHook(
            ({ token, teamId }: Props) =>
                useIt(me(accessTokenSessionKey(token) ?? "", teamId), token),
            { initialProps: A1 as Props }
        );
        await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
        view.rerender(A2);
        expect(load).toHaveBeenCalledTimes(1);
        view.rerender(A2_TEAM2);
        expect(load).toHaveBeenCalledTimes(2);
        expect(load).toHaveBeenLastCalledWith(A2.token, "t2");
        view.rerender({ ...B, teamId: "t2" });
        expect(load).toHaveBeenCalledTimes(3);
    });

    it("to-dos: not read again on a renewal", async () => {
        const view = renderHook(
            ({ token, teamId }: Props) =>
                useTodoGroups(me(accessTokenSessionKey(token) ?? "", teamId), token),
            { initialProps: A1 as Props }
        );
        await waitFor(() => expect(loadTodoGroups).toHaveBeenCalledTimes(1));
        view.rerender(A2);
        expect(loadTodoGroups).toHaveBeenCalledTimes(1);
        view.rerender(A2_TEAM2);
        await waitFor(() => expect(loadTodoGroups).toHaveBeenCalledTimes(2));
    });

    it("runtime config: the poll is not restarted by a renewal", () => {
        const start = vi.spyOn(runtimeConfigService, "start").mockImplementation(() => {});
        const setToken = vi.spyOn(runtimeConfigService, "setAccessToken");
        const view = renderHook(({ token }) => useRuntimeConfigBootstrap(token, "a"), {
            initialProps: A1,
        });
        view.rerender(A2);
        expect(start).toHaveBeenCalledTimes(1);
        expect(setToken).toHaveBeenLastCalledWith(A2.token);
        view.rerender(B);
        expect(start).toHaveBeenCalledTimes(2);
        start.mockRestore();
    });

    it("sidebar folder loader keeps its identity, so its effect does not re-run", () => {
        const view = renderHook(({ token }) => useSprintMilestoneManagement(token), {
            initialProps: A1,
        });
        const loader = view.result.current.loadFoldersForProject;
        view.rerender(A2);
        expect(view.result.current.loadFoldersForProject).toBe(loader);
    });
});
