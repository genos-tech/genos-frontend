/**
 * MIP-3596: a mention toast for a row with a task link names the task by its display id, not the
 * project chat the row is listed under.
 */

import { describe, expect, it } from "vitest";

import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { buildActivityIntent } from "../services/notifications/notificationRouter";
import type { ActivityMessageProps } from "../types/chat";

const myself = { userId: "me-0000", userName: "Me", userEmail: "", teamId: "t1" } as never;
const PM_CHANNEL = "0d47f3e6-9a0f-4f35-a6b2-21b57a7761dd";
const actor = { userId: "b-1111", userName: "Bob", userEmail: "" };
const useTEM = { teamMemberProfiles: {}, currentTeam: null } as never;
const useCM = { allChats: [] } as never;

/** A mention in a task comment, as the API sends it. */
const row = (meta: Record<string, unknown>, message: Record<string, unknown> = {}) =>
    v3ActivityToLegacy(
        {
            id: "act-1",
            activityType: 3,
            recipientUserId: "me-0000",
            teamId: "t1",
            channelId: PM_CHANNEL,
            channelKind: 3,
            messageId: "m-1",
            surfaceType: null,
            actor,
            meta,
            isRead: false,
            tsCreated: "2026-12-24T09:00:00Z",
            message: {
                id: "m-1",
                channelId: PM_CHANNEL,
                channelKind: 3,
                isThreadReply: true,
                parentId: "root-1",
                seq: 3,
                taskId: 14301,
                displayId: "WR-13",
                bodyText: "@Me have a look",
                metadata: { taskCommentId: 2 },
                sender: { ...actor, isSystemUser: false },
                ...message,
            },
        } as never,
        myself
    );

const title = (activity: ActivityMessageProps) =>
    buildActivityIntent(activity, myself, useTEM, useCM)?.title;

const linked = { taskUrl: "/workspace/tasks/project/1064/task/14301" };

describe("the mention toast of a row with a task link", () => {
    it("names the task by its display id", () => {
        expect(title(row(linked))).toBe("Bob mentioned you in WR-13");
    });

    it("names no project chat when the row has no display id", () => {
        expect(title(row(linked, { displayId: null }))).toBe("Bob mentioned you in Project chat");
    });
});

describe("the mention toast of a row without a task link", () => {
    it("names the project chat", () => {
        expect(title({ ...row({}), chatName: "Web revamp" })).toBe(
            "Bob mentioned you in Project • Web revamp"
        );
    });
});
