/**
 * Mika's browser, or Mika's Mac app, for the list of notification cases (MIP-4125).
 *
 * What left the server for a case (`notification_traffic.json`, recorded by genos-api) goes in where
 * it goes in for real: the live events through the socket's handlers, the pushes through
 * `public/sw.js`. What comes out is counted: messages in Genos, and cards on the computer.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook } from "@testing-library/react";
import { vi } from "vitest";

import { AvatarContextProvider } from "../../components/ui/avatars/AvatarContext";
import { rememberTeamList } from "../../features/admin/services/teamListCache";
import { HuddleRings } from "../../features/huddle/HuddleRings";
import {
    refreshLiveHuddles,
    resetLiveHuddles,
    setHuddleSession,
} from "../../features/huddle/liveHuddles";
import type { LiveList } from "../../features/huddle/types";
import {
    cleanupWebSocketHandlers,
    setupWebSocketHandlers,
} from "../../hooks/common/handlers/websocket-handlers";
import { useLinkedApp } from "../../hooks/common/useLinkedApp";
import { useOtherTeamActivity } from "../../hooks/common/useOtherTeamActivity";
import { useOtherTeams } from "../../hooks/common/useOtherTeams";
import { useInboxResync } from "../../hooks/inbox/useInboxResync";
import { useOtherTeamInbox } from "../../hooks/inbox/useOtherTeamInbox";
import { channelService } from "../../services/channel/channelService";
import { registerSocketRouter } from "../../services/channel/socketRouter";
import { notifyAgentRunComplete } from "../../services/notifications/agentRunNotice";
import { resetCardReceiptsForTests } from "../../services/notifications/cardReceipts";
import { intentDestination } from "../../services/notifications/intentDestination";
import { NotificationManager } from "../../services/notifications/notificationManager";
import { NotificationsContext } from "../../services/notifications/notificationsContextState";
import { initPushBridge, resetPushBridgeForTests } from "../../services/notifications/pushBridge";
import type { NotificationIntent } from "../../services/notifications/types";
import type { Team } from "../../types/admin";
import type { Channel } from "../../types/channel";
import type { InboxItemProps } from "../../types/common";
import { getDeviceId } from "../../utils/deviceId";
import { server } from "./fakeServer";
import list from "./notification_cases.json";
import recorded from "./notification_traffic.json";

export type Place = keyof typeof list.places;
export type Answer = "message" | "card" | "notification" | "nothing" | "two cards";
export type Words = { title: string; place?: string; text?: string; opens?: string };
type Told = Answer | { shows: string; why: string };
export type Case = {
    id: string;
    what: string;
    shows: keyof typeof list.patterns;
    why?: string;
    after?: string;
    differs?: Partial<Record<Place, Told>>;
    today?: Partial<Record<Place, Answer>> & {
        silenced_in_genos_by?: string[];
        silenced_outside_by?: string[];
        tracked_by: string[];
    };
    switch?: string;
    on_at_first?: boolean;
    silenced_by: string[];
    words?: Partial<Record<"card" | "phone" | "message", Words | null>>;
};
type Push = { title: string; body?: string; url?: string; tag?: string };
export type Traffic = {
    live: { event: string; data: Record<string, unknown> }[];
    /** Only where it is not the same for somebody with another team open. */
    live_in_other_team?: Traffic["live"];
    push: Push[];
    push_while_in_genos: Push[];
    handed_to_mac_app: Record<string, unknown>[];
};

export const cases = list.cases as unknown as Case[];
export const traffic = recorded as unknown as Record<string, Traffic>;

/** What the list says for this case and place, today. */
export const shows = (one: Case, place: Place): Answer => {
    const told: Told =
        one.today?.[place] ??
        one.differs?.[place] ??
        (list.patterns[one.shows] as Record<Place, Told>)[place];
    return (typeof told === "string" ? told : told.shows) as Answer;
};

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
export const MIKA = id(1);
export const TEAM = id(11);
export const OPEN_TEAM = id(13);
const NAMES: Record<string, string> = { [MIKA]: "Mika", [id(2)]: "Aoi", [id(3)]: "Ren" };
const PROJECT = 900201;
/** The time of everything in the recorded traffic. */
export const NOW = new Date("2027-01-04T09:00:00Z");

/** Mika's chats. */
const CHATS = [
    { id: id(21), kind: 1, title: "", projectId: null },
    { id: id(22), kind: 2, title: "Design", projectId: null },
    { id: id(23), kind: 4, title: "", projectId: null },
    { id: id(24), kind: 3, title: "Website", projectId: PROJECT },
    { id: id(26), kind: 2, title: "Reports", projectId: null },
];

const myself = (teamId: string) =>
    ({
        userId: MIKA,
        userName: "Mika",
        userEmail: "",
        teamId,
        teamName: "",
        avatarImgPath: "",
    }) as never;

const people = Object.fromEntries(
    Object.entries(NAMES).map(([userId, userName]) => [userId, { userId, userName }])
);

export type Seen = { by: "page" | "push" | "mac"; title: string; text: string; opens?: string };

const opensAt = (intent: NotificationIntent): string => {
    const to = intentDestination(intent);
    switch (to.kind) {
        case "callback":
            return "the answer";
        case "note":
            return `/workspace/notes/${["", "my", "task", "chat"][to.noteType]}/${to.noteId}`;
        case "chat": {
            const slug = ["", "dm", "gm", "pm", "mdm"][to.chatType];
            const thread = to.threadId ? `/thread/${to.threadId}` : "";
            return `/workspace/chat/${slug}/${to.chatId}${thread}`;
        }
        default:
            return to.path;
    }
};

const getToken = () => "token";
const settle = () => new Promise((done) => setImmediate(done));

const fakeSocket = () => {
    const handlers = new Map<string, Set<(data: unknown) => void>>();
    return {
        connected: false,
        on: (name: string, fn: (data: unknown) => void) => {
            if (!handlers.has(name)) handlers.set(name, new Set());
            handlers.get(name)!.add(fn);
        },
        off: (name: string, fn?: (data: unknown) => void) => {
            if (fn) handlers.get(name)?.delete(fn);
            else handlers.delete(name);
        },
        say: (name: string, data: unknown) => handlers.get(name)?.forEach((fn) => fn(data)),
        hears: (name: string) => handlers.has(name),
    };
};

/** `public/sw.js` with the one page it may have. */
const worker = (cards: Seen[], page: { visible: boolean } | null) => {
    const listeners = new Map<string, (event: unknown) => void>();
    const clients = page
        ? [
              {
                  url: "https://app.test/workspace",
                  visibilityState: page.visible ? "visible" : "hidden",
                  postMessage: (data: unknown, ports: MessagePort[] = []) =>
                      heard.forEach((fn) => fn({ data, ports })),
              },
          ]
        : [];
    const self = {
        addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
        clients: { matchAll: async () => clients, claim: () => {} },
        location: { origin: "https://app.test" },
        navigator: { userAgent: "AppleWebKit/537.36 Chrome/143.0.0.0" },
        registration: {
            showNotification: async (
                title: string,
                options: { body: string; data: { url: string } }
            ) =>
                void cards.push({
                    by: "push",
                    title,
                    text: options.body,
                    opens: options.data.url,
                }),
        },
    };
    new Function("self", "caches", "fetch", readFileSync(resolve("public/sw.js"), "utf-8"))(
        self,
        {},
        fetch
    );
    return async (payload: Push) => {
        const waits: Promise<unknown>[] = [];
        listeners.get("push")!({
            data: { json: () => payload },
            waitUntil: (work: Promise<unknown>) => waits.push(work),
        });
        await Promise.all(waits);
    };
};
/** What the page listens to from its service worker. */
const heard = new Set<(event: unknown) => void>();

const stub = (name: string, value: unknown) =>
    Object.defineProperty(window, name, { configurable: true, writable: true, value });

/** Runs one case with Mika in one place. */
export const seenIn = async (
    place: "in_genos" | "other_team" | "other_window" | "closed" | "mac_app",
    one: Case,
    choose: (manager: NotificationManager) => void = () => {},
    /** The server sends no push and hands nothing over: what the page does by itself. */
    alone = false
): Promise<{ messages: Seen[]; cards: Seen[] }> => {
    const cards: Seen[] = [];
    const { push } = traffic[one.id];
    if (place === "closed") {
        const deliver = worker(cards, null);
        for (const one of push) await deliver(one);
        return { messages: [], cards };
    }

    const inUse = place === "in_genos" || place === "other_team";
    const team = place === "other_team" ? OPEN_TEAM : TEAM;
    // Genos was opened a moment before.
    vi.useFakeTimers({
        now: NOW.getTime() - 2_000,
        toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    localStorage.clear();
    localStorage.setItem("userId", MIKA);
    localStorage.setItem("teamId", team);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(inUse ? "visible" : "hidden");
    vi.spyOn(document, "hasFocus").mockReturnValue(inUse);
    heard.clear();
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            addEventListener: (_: string, fn: (event: unknown) => void) => heard.add(fn),
            getRegistration: async () => undefined,
        },
    });
    stub("isSecureContext", true);
    stub("PushManager", class {});
    stub(
        "Notification",
        class {
            static permission = "granted";
            onclick: (() => void) | null = null;
            constructor(title: string, { body }: { body: string }) {
                cards.push({ by: "page", title, text: body });
                const card = cards[cards.length - 1];
                setTimeout(() => {
                    clicked = card;
                    this.onclick?.();
                }, 60_000);
            }
            close() {}
        }
    );
    let clicked: Seen | null = null;
    if (place === "mac_app") {
        stub("genosDesktop", {
            notify: ({ title, body }: { title: string; body: string }, open: () => void) => {
                const card: Seen = { by: "mac", title, text: body };
                cards.push(card);
                setTimeout(() => {
                    clicked = card;
                    open();
                }, 60_000);
            },
        });
    } else {
        delete (window as { genosDesktop?: unknown }).genosDesktop;
    }

    resetCardReceiptsForTests();
    resetPushBridgeForTests();
    resetLiveHuddles();
    channelService.setCurrentTeamId(null);
    channelService.setCurrentTeamId(team);
    const chats = CHATS.filter(({ kind }) => team === TEAM || kind === 1);
    for (const { id, kind, title } of chats) {
        channelService.handleChannelCreated({
            id,
            kind,
            title,
            teamId: TEAM,
            members: [],
        } as unknown as Channel);
    }
    server.stored = [];
    server.inbox = {};
    server.openTeam = team;
    server.teams = [
        { teamId: TEAM, teamName: "Acme" },
        { teamId: OPEN_TEAM, teamName: "Book club" },
        { teamId: id(12), teamName: "Garden club" },
    ] as Team[];
    // The third is the one they join: the page does not have it yet.
    rememberTeamList(MIKA, server.teams.slice(0, 2));

    const manager = new NotificationManager({
        currentUserId: MIKA,
        onOpenIntent: (intent) => {
            if (clicked) clicked.opens = opensAt(intent);
        },
    });
    manager.setPushActive(true);
    if (one.on_at_first === false) manager.setSubCategoryEnabled(one.switch as never, true);
    choose(manager);
    const messages: Seen[] = [];
    manager.subscribeToasts((intent) =>
        messages.push({
            by: "page",
            title: intent.title,
            text: intent.body,
            opens: opensAt(intent),
        })
    );

    initPushBridge(() => "token");
    const [older, v3] = [fakeSocket(), fakeSocket()];
    const useTEM = { teamMemberProfiles: people, currentTeam: { teamId: team } } as never;
    const useCM = {
        allChats: chats.map(({ id, kind, title, projectId }) => ({
            chatId: id,
            chatType: kind,
            chatName: title,
            ...(projectId ? { project: { projectId } } : {}),
        })),
        funcSetActivityMessages: vi.fn(),
        setAllChats: vi.fn(),
    } as never;
    setupWebSocketHandlers(
        older as never,
        myself(team),
        "token",
        null,
        0,
        vi.fn(),
        vi.fn(),
        useCM,
        useTEM,
        manager
    );
    const leave = registerSocketRouter(v3 as never);
    const inbox = renderHook(() => useInboxResync(myself(team), "token", manager, vi.fn()));
    const otherTeams = renderHook(() => {
        const me = { myself: myself(team), accessToken: "token" };
        const teams = useOtherTeams({ ...me, setMyself: vi.fn(), navigate: vi.fn() });
        useOtherTeamInbox({ ...me, manager, teams });
        useOtherTeamActivity({ ...me, manager, teams });
    });
    const linkedApp = renderHook(() =>
        useLinkedApp({ manager, accessToken: "token", getToken, session: MIKA, enabled: true })
    );
    setHuddleSession({ accessToken: "token", userId: MIKA });
    server.huddles = { ...server.huddles, huddles: [], missed: [], rings: [] };
    await refreshLiveHuddles();
    const contexts = {
        notifications: { manager } as never,
        avatars: { myself: people[MIKA], teamMemberProfiles: people } as never,
    };
    const rings = createElement(HuddleRings, { accessToken: "token" });
    const page = render(
        createElement(
            CssVarsProvider,
            null,
            createElement(
                NotificationsContext.Provider,
                { value: contexts.notifications },
                createElement(AvatarContextProvider, { value: contexts.avatars, children: rings })
            )
        )
    );

    await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
    });

    const deliver = worker(cards, { visible: inUse });
    const play = async (sent: Traffic, pushes: Push[]) => {
        await act(async () => {
            for (const { event, data } of (place === "other_team" && sent.live_in_other_team) ||
                sent.live) {
                if (event === "huddles.read") server.huddles = data as unknown as LiveList;
                else if (event === "message") older.say("message", data);
                else {
                    if (event === "inbox.changed") {
                        const { teamId, items } = data as { teamId: string; items: never[] };
                        server.inbox = { [teamId]: items as InboxItemProps[] };
                    }
                    if (!v3.hears(event)) throw new Error(`the page does not hear ${event}`);
                    v3.say(event, data);
                }
                await settle();
            }
            if (one.id.startsWith("ai_answer_") && sent === traffic[one.id]) {
                notifyAgentRunComplete(manager, {
                    surface: "spotlight",
                    askedQuery: "What is late?",
                    runId: id(41),
                    turnId: 1,
                    error: one.id.startsWith("ai_answer_failed") ? "error" : null,
                    onOpen: () => {},
                });
            }
            for (const card of place === "mac_app" && !alone ? sent.handed_to_mac_app : []) {
                v3.say("app.card", { ...card, id: "card", apps: [getDeviceId()] });
                await settle();
            }
            for (const one of pushes) {
                const arriving = deliver(one);
                await settle();
                await arriving;
            }
            for (let i = 0; i < 10; i++) {
                await settle();
                await vi.advanceTimersByTimeAsync(1_000);
            }
        });
    };
    const pushesOf = (sent: Traffic) =>
        alone || place === "mac_app" ? [] : inUse ? sent.push_while_in_genos : sent.push;
    try {
        if (one.after) {
            await play(traffic[one.after], pushesOf(traffic[one.after]));
            messages.length = 0;
            cards.length = 0;
        }
        await play(traffic[one.id], pushesOf(traffic[one.id]));
        // The cards of calls stand in Genos until they are answered.
        if (inUse) {
            for (const ring of document.querySelectorAll('[data-testid^="huddle-ring-"]')) {
                const [who, said] = ring.querySelectorAll('[role] > *, [role="alert"] > *');
                messages.push({
                    by: "page",
                    title: `${who?.textContent} · ${said?.textContent}`,
                    text: "",
                });
            }
        }
        // A click, much later.
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
        });
    } finally {
        page.unmount();
        inbox.unmount();
        otherTeams.unmount();
        linkedApp.unmount();
        leave();
        cleanupWebSocketHandlers(older as never);
        resetLiveHuddles();
        vi.useRealTimers();
        vi.restoreAllMocks();
        delete (window as { genosDesktop?: unknown }).genosDesktop;
    }
    return { messages, cards };
};
