/**
 * MIP-3601: a mention in a reply under a task card raises a toast. The app sends such a reply as
 * a task comment, so its row carries the comment's number; a person who is not on the project
 * also gets a task link on it. The project bot's thread notes stay silent, task link or not.
 */

import { describe, expect, it } from "vitest";

import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { intentDestination } from "../services/notifications/intentDestination";
import { buildActivityIntent } from "../services/notifications/notificationRouter";

const myself = { userId: "me-0000", userName: "Me", userEmail: "", teamId: "t1" } as never;
const PM_CHANNEL = "0d47f3e6-9a0f-4f35-a6b2-21b57a7761dd";
const TASK = "/workspace/tasks/project/1064/task/14301";
const actor = { userId: "b-1111", userName: "Bob", userEmail: "" };
const useTEM = { teamMemberProfiles: {}, currentTeam: null } as never;
const useCM = { allChats: [] } as never;

/** A mention row for a reply under a task's card, as the API sends it. */
const intent = ({
    meta = {},
    metadata = {},
    isSystemUser = false,
}: {
    meta?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
    isSystemUser?: boolean;
}) =>
    buildActivityIntent(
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
                    parentId: "card-1",
                    seq: 3,
                    taskId: 14301,
                    displayId: "WR-13",
                    bodyText: "@Me have a look",
                    metadata,
                    sender: { ...actor, isSystemUser },
                },
            } as never,
            myself
        ),
        myself,
        useTEM,
        useCM
    );

const linked = { taskUrl: TASK };
const comment = { taskCommentId: 2 };

describe("a mention in a reply under a task card", () => {
    it("toasts a person who is not on the project, and a click opens the task there", () => {
        const toast = intent({ meta: linked, metadata: comment });
        expect(toast?.category).toBe("mention_task_comment");
        expect(toast?.title).toBe("Bob mentioned you in WR-13");
        expect(intentDestination(toast!)).toEqual({ kind: "path", path: `${TASK}/comment/2` });
    });
});

describe("the project bot's thread note", () => {
    it.each([
        ["with a task link", linked],
        ["without one", {}],
    ])("raises no toast, %s", (_name, meta) => {
        expect(intent({ meta, isSystemUser: true })).toBeNull();
    });
});
