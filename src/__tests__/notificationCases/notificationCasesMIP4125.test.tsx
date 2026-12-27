/**
 * Every notification does in the web page what the list says (MIP-4125).
 *
 * `notification_cases.json` lists every case; `notification_traffic.json` is what left the server
 * for each. genos-api owns both and tests its side (`origin/tests/test_notification_cases.py`).
 * `npm run notification-cases` copies them here, and CI fails when the copies are old.
 *
 * To add or change a case: README.md of genos-api, "Notifications".
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual as isEqual } from "node:util";
import { describe, expect, it, vi } from "vitest";

import { ITEM_TYPE_CONFIG, NOTICE_CONFIG } from "../../features/inbox/components/inboxItemConfig";
import {
    NOTIFICATION_CATEGORIES,
    type NotificationCategory,
} from "../../services/notifications/categories";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import list from "./notification_cases.json";
import { cases, seenIn, shows, traffic, type Case, type Seen } from "./notificationWorld";

vi.mock("../../db/workers/channels", async () => {
    const { server } = await import("./fakeServer");
    const answer = async (method: string) => {
        if (method === "popInboxItems") return server.stored;
        if (method === "loadInbox") {
            server.stored = [...server.stored, ...(server.inbox[server.openTeam] ?? [])];
        }
        return undefined;
    };
    return {
        inboxChannel: { request: vi.fn(answer) },
        activityChannel: { request: vi.fn() },
        chatChannel: { request: vi.fn() },
    };
});

vi.mock("../../features/inbox/services/loadInbox", () => ({
    loadInbox: async (teamId: string) => ({
        serverTime: new Date().toISOString(),
        items: (await import("./fakeServer")).server.inbox[teamId] ?? [],
    }),
}));
vi.mock("../../features/admin/services/loadMyTeams", async (original) => ({
    ...(await original<object>()),
    loadMyTeams: async () => (await import("./fakeServer")).server.teams,
}));
vi.mock("../../features/chat/services/readTeamChat", () => ({
    readTeamChat: async (_token: string, chatId: string) => {
        const [{ teamId }] = (await import("./fakeServer")).server.teams;
        return { chatId, chatType: 2, chatName: "Design", teamId };
    },
}));
vi.mock("../../features/huddle/huddleApi", async (original) => ({
    ...(await original<object>()),
    fetchLiveHuddles: async () => (await import("./fakeServer")).server.huddles,
}));
vi.mock("../../services/notifications/linkedApp", async (original) => ({
    ...(await original<object>()),
    sayAppRuns: async () => false,
    sayAppStopped: async () => {},
    fetchAppLink: async () => null,
}));
vi.mock("../../features/huddle/ringSound", () => ({ startRinging: () => () => {} }));
vi.mock("../../features/admin/services/getMyProfile", () => ({ getMyProfile: async () => null }));
vi.mock("../../features/chat/components/sidebar/activity/services/addActivityMessage", () => ({
    addActivityMessage: async () => {},
}));
vi.mock("../../services/channel/channelAppeared", () => ({
    handleChannelAppeared: () => {},
    cancelChannelAppeared: () => {},
}));

const PLACES = ["in_genos", "other_team", "other_window", "closed", "mac_app"] as const;
const UPDATE = !!process.env.UPDATE_NOTIFICATION_CASES;
const FILE = resolve("src/__tests__/notificationCases/notification_cases.json");

/** As genos-api writes it. */
const asFile = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

/** All cases are asked before it fails. */
const each = async (check: (one: Case) => Promise<unknown>, after = () => {}) => {
    const wrong: string[] = [];
    for (const one of cases) {
        const found = await check(one);
        if (found) wrong.push(`${one.id}: ${JSON.stringify(found)}`);
    }
    after();
    expect(wrong).toEqual([]);
};
const answer = ({ messages, cards }: { messages: Seen[]; cards: Seen[] }): string => {
    if (messages.length + cards.length === 0) return "nothing";
    if (messages.length + cards.length === 1) return messages.length ? "message" : "card";
    return messages.length ? "message and card" : "two cards";
};
describe("what shows", () => {
    it.each(PLACES)(
        "%s",
        async (place) => {
            const wrongWords = (one: Case, [first]: Seen[]) => {
                if (place !== "in_genos" || !first) return null;
                const { title, text, opens } = first;
                const says = { title, ...(text ? { text } : {}), ...(opens ? { opens } : {}) };
                if (UPDATE) one.words = { ...one.words, message: says };
                return isEqual(says, one.words?.message)
                    ? null
                    : { list: one.words?.message, says };
            };
            await each(
                async (one) => {
                    const seen = await seenIn(place, one);
                    const [should, now] = [shows(one, place), answer(seen)];
                    return now === should
                        ? wrongWords(one, seen.messages)
                        : { list: should, now, ...seen };
                },
                () => {
                    if (UPDATE && place === "in_genos") writeFileSync(FILE, asFile(list));
                }
            );
        },
        300_000
    );
});

/** The server's own push and email for these are tested in genos-api. */
describe.each(["in_genos", "other_window", "mac_app"] as const)(
    "what the person switched off stays away: %s",
    (place) => {
        const told = async (one: Case, choose?: (manager: NotificationManager) => void) => {
            const { messages, cards } = await seenIn(place, one, choose, true);
            return [...messages, ...cards];
        };
        /** With the default settings, does the page itself tell of this? In Genos a call stands
         *  until it is answered: without a sound when it is off or muted. */
        const tells = async (one: Case) =>
            !!one.switch &&
            !(place === "in_genos" && one.switch === "huddle_ring") &&
            (await told(one)).length > 0;

        it("its switch", async () => {
            await each(async (one) => {
                if (!(await tells(one))) return null;
                const off = await told(one, (manager) => switchOff(manager, one.switch as string));
                if (off.length) return off;
                if (one.on_at_first !== false) return null;
                const atFirst = await told({ ...one, on_at_first: true });
                return atFirst.length ? { "at first": atFirst } : null;
            });
        }, 300_000);

        it("a muted chat, thread, task or note", async () => {
            await each(async (one) => {
                if (!(await tells(one))) return null;
                const silent: string[] = [];
                for (const [kind, mute] of Object.entries(MUTES)) {
                    if (!(await told(one, mute)).length) silent.push(kind);
                }
                const listed = one.today?.silenced_in_genos_by ?? one.silenced_by;
                return isEqual(silent, listed) ? null : { list: listed, now: silent };
            });
        }, 300_000);
    }
);

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
/** The switches of a group with one row in Settings. */
const switchOff = (manager: NotificationManager, name: string) => {
    if (name === "ai_app") manager.setGroupEnabled("ai_apps", false);
    else manager.setSubCategoryEnabled(name as NotificationCategory, false);
};
const MUTES: Record<string, (manager: NotificationManager) => void> = {
    chat: (manager) => {
        for (const [kind, chat] of [
            [1, 21],
            [2, 22],
            [4, 23],
            [3, 24],
            [2, 26],
        ])
            manager.mute(kind, id(chat));
    },
    thread: (manager) => {
        for (const root of [31, 32])
            manager.muteTarget({ targetType: "thread", targetId: id(root) });
    },
    task: (manager) => {
        for (const task of [900101, 900102, 900111])
            manager.muteTarget({ targetType: "task", targetId: task });
    },
    note: (manager) => {
        for (const noteType of [1, 2, 3])
            manager.muteTarget({ targetType: "note", targetId: 900300 + noteType, noteType });
    },
};

describe("nothing is left out of the list", () => {
    it("every switch of Settings", () => {
        const known = new Set(cases.map((one) => one.switch));
        const missing = NOTIFICATION_CATEGORIES.map(({ key }) => key).filter(
            (key) => !known.has(key === "ai_apps" ? "ai_app" : key)
        );
        expect(missing).toEqual([]);
    });

    it("every kind of Inbox item", () => {
        const items = Object.values(traffic).flatMap(({ live }) =>
            live
                .filter(({ event }) => event === "inbox.changed")
                .flatMap(
                    ({ data }) => data.items as { itemType: number; itemOptionals: unknown }[]
                )
        );
        const types = new Set(items.map((item) => String(item.itemType)));
        // 6: the daily digest, which is no longer made.
        const missing = Object.keys(ITEM_TYPE_CONFIG).filter(
            (type) => type !== "6" && !types.has(type)
        );
        expect(missing).toEqual([]);
        const kinds = new Set(items.map((item) => (item.itemOptionals as Kind)?.kind));
        expect(Object.keys(NOTICE_CONFIG).filter((kind) => !kinds.has(kind))).toEqual([]);
    });

    /** A new place that announces something: add its cases to the list, then its file here. */
    it("every place that announces something", () => {
        const places = Object.entries(
            import.meta.glob("../../**/*.{ts,tsx}", {
                eager: true,
                query: "?raw",
                import: "default",
            })
        )
            .filter(([path]) => !/__tests__|\.test\./.test(path))
            .filter(([, code]) =>
                /[mM]anager\)?[?!]?\.(notify|catchUp|showHanded)\(|new Notification\(|showNotification\(/.test(
                    code as string
                )
            )
            .map(([path]) => path.replace("../../", ""))
            .sort();
        expect(places).toEqual([
            "features/huddle/HuddleRings.tsx",
            "hooks/common/handlers/websocket-handlers.ts",
            // The Mac app: what the server handed over, and what was missed while it was offline.
            "hooks/common/useLinkedApp.ts",
            "hooks/common/useMissedCards.ts",
            "hooks/common/useOtherTeamActivity.ts",
            "services/notifications/agentRunNotice.ts",
            "services/notifications/inboxNotice.ts",
            "services/notifications/notificationManager.ts",
            "services/notifications/reminderNotice.ts",
        ]);
    });
});
type Kind = { kind?: string } | null;
