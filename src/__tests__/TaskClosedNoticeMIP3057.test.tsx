/**
 * MIP-3057: a task's assignee and reporter are told when it is CLOSED. The API writes a
 * channel-less task-body row (`THREAD_REPLY`, surface 5) flagged `meta.taskClosed`. It is not a
 * comment and not a mention, so the app must not word it as either:
 *
 *  - the adapter keeps the flag (`isTaskClosed`) and leaves `isComment` and the mention ids alone;
 *  - the toast reads "<who> closed a task" with the task's title as its body, under its own
 *    `task_closed` category (MIP-3072), and "A task was closed" when no one closed it (a merged
 *    pull request has no actor);
 *  - the feed row carries a "Closed" chip, and a comment row does not.
 *
 * Driven from the wire end (`activity.created` payload -> adapter -> intent) so a trimmed object
 * that dropped `meta` on the way would fail here.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { ActivityTypeChips } from "../features/chat/components/sidebar/activity/ActivityTypeChips";
import { NotificationManager } from "../services/notifications/notificationManager";
import { buildActivityIntent } from "../services/notifications/notificationRouter";
import {
    DEFAULT_NOTIFICATION_PREFERENCE,
    NotificationPreference,
} from "../services/notifications/types";

afterEach(cleanup);

const myself = {
    userId: "me",
    userName: "Me",
    userEmail: "me@test",
    avatarImgPath: "",
    teamId: "t1",
    teamName: "T",
    tsLastSeen: "",
    tsJoined: "",
} as never;
const useTEM = { teamMemberProfiles: {}, currentTeam: null } as never;
const useCM = { allChats: [] } as never;

const CLOSED_META = {
    taskClosed: true,
    taskId: 3,
    projectId: 1,
    displayId: "APO-3",
    firstLineContent: "Fix the login redirect",
};

/** What the API sends for "task closed": a channel-less task-body row, no message. */
const closedWire = (opts: { actor?: string | null; meta?: Record<string, unknown> } = {}) =>
    ({
        id: "act-closed",
        activityType: 1,
        surfaceType: 5,
        recipientUserId: "me",
        teamId: "t1",
        channelId: null,
        channelKind: null,
        messageId: null,
        actor:
            opts.actor === null
                ? null
                : { userId: opts.actor ?? "u9", userName: "Ada", userEmail: "ada@test" },
        message: null,
        meta: { ...CLOSED_META, ...opts.meta },
        isRead: false,
        tsCreated: "2026-12-10T10:00:00Z",
    }) as never;

/** The same surface, a colleague's inline comment: must keep reading as a comment. */
const commentWire = () =>
    ({
        id: "act-comment",
        activityType: 1,
        surfaceType: 5,
        recipientUserId: "me",
        teamId: "t1",
        channelId: null,
        channelKind: null,
        messageId: null,
        actor: { userId: "u9", userName: "Ada", userEmail: "ada@test" },
        message: null,
        meta: {
            projectName: "Apollo",
            projectId: 1,
            taskId: 3,
            isComment: true,
            firstLineContent: "Looks good to me",
        },
        isRead: false,
        tsCreated: "2026-12-10T10:00:00Z",
    }) as never;

const intentOf = (wire: never) =>
    buildActivityIntent(v3ActivityToLegacy(wire, myself), myself, useTEM, useCM);

describe("the adapter", () => {
    it("keeps the closed flag and neither a comment nor a mention", () => {
        const activity = v3ActivityToLegacy(closedWire(), myself);

        expect(activity.isTaskClosed).toBe(true);
        expect(activity.isComment).toBe(false);
        expect(activity.mentionedUserIds).toEqual([]);
        expect(activity.chatType).toBe(5);
        expect(activity.taskId).toBe(3);
        expect(activity.displayId).toBe("APO-3");
    });

    it("leaves the flag off for a comment row", () => {
        const activity = v3ActivityToLegacy(commentWire(), myself);

        expect(activity.isTaskClosed).toBe(false);
        expect(activity.isComment).toBe(true);
    });

    it("reads an absent or falsy flag as not closed", () => {
        for (const value of [false, 0, "", null, undefined]) {
            const wire = closedWire({ meta: { taskClosed: value } });
            expect(v3ActivityToLegacy(wire, myself).isTaskClosed).toBe(false);
        }
    });
});

describe("the toast", () => {
    it("says who closed which task, under its own category", () => {
        const intent = intentOf(closedWire());

        expect(intent).not.toBeNull();
        expect(intent!.title).toBe("Ada closed a task");
        expect(intent!.body).toBe("Fix the login redirect");
        expect(intent!.category).toBe("task_closed");
        expect(intent!.source).toMatchObject({ surfaceType: 5, taskId: 3, projectId: 1 });
    });

    it("never reads as a mention or a comment", () => {
        const intent = intentOf(closedWire())!;

        expect(intent.title).not.toMatch(/mention|comment/i);
        expect(String(intent.category)).not.toMatch(/mention/);
    });

    it("still tells the person when nobody closed it (a merged pull request)", () => {
        const intent = intentOf(closedWire({ actor: null }));

        expect(intent).not.toBeNull();
        expect(intent!.title).toBe("Genos closed a task");
        expect(intent!.body).toBe("Fix the login redirect");
    });

    it("tells nobody about a close they made themselves", () => {
        expect(intentOf(closedWire({ actor: "me" }))).toBeNull();
    });

    it("leaves a comment row's toast as it was", () => {
        const intent = intentOf(commentWire())!;

        expect(intent.title).toBe("Ada left a comment");
        expect(intent.category).toBe("comments");
    });

    it("does not let an actorless comment through: only a close may have no sender", () => {
        const wire = commentWire() as unknown as { actor: unknown };
        wire.actor = null;

        expect(intentOf(wire as never)).toBeNull();
    });
});

describe("the switch (MIP-3072)", () => {
    const notificationManager = new NotificationManager({ currentUserId: "me" });
    const enabled = (patch: Partial<NotificationPreference>) => {
        notificationManager.hydratePreferences({ ...DEFAULT_NOTIFICATION_PREFERENCE, ...patch });
        return {
            closed: notificationManager.isCategoryEnabled("task_closed"),
            comments: notificationManager.isCategoryEnabled("comments"),
        };
    };
    it("is on until switched off", () => {
        expect(enabled({})).toEqual({ closed: true, comments: true });
    });

    it("switches closes off and leaves comment notices on", () => {
        expect(enabled({ categorySettings: { task_closed: false } })).toEqual({
            closed: false,
            comments: true,
        });
    });

    it("goes off with the whole Task comments group", () => {
        expect(enabled({ enableTaskComments: false })).toEqual({ closed: false, comments: false });
    });

    it("is kept when another switch is saved", () => {
        enabled({ categorySettings: { task_closed: false } });
        notificationManager.setSubCategoryEnabled("inbox", false);

        expect(notificationManager.getPreferences().categorySettings).toEqual({
            task_closed: false,
            inbox: false,
        });
    });
});

describe("the feed chip", () => {
    const chips = (wire: never) =>
        render(
            <CssVarsProvider>
                <ActivityTypeChips
                    activity={v3ActivityToLegacy(wire, myself)}
                    chatTypeLookup={{ 5: "Task" }}
                />
            </CssVarsProvider>
        );

    it("shows a Closed chip next to the task chips on a close", () => {
        chips(closedWire());

        expect(screen.getByText("Closed")).toBeTruthy();
        expect(screen.getByText("APO-3")).toBeTruthy();
        expect(screen.queryByText("Comment")).toBeNull();
        expect(screen.queryByText("Reply")).toBeNull();
        expect(screen.queryByText("Mention")).toBeNull();
    });

    it("shows the Comment chip and no Closed chip on a comment", () => {
        chips(commentWire());

        expect(screen.getByText("Comment")).toBeTruthy();
        expect(screen.queryByText("Closed")).toBeNull();
    });
});
