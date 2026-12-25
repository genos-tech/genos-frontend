/**
 * MIP-3871: the line at the foot of the chat sidebar counts unread chats, and says chats.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ChatSidebar } from "../features/chat/components/sidebar/ChatSidebar";
import { fmt, getMessages, loadLocale, type Locale } from "../i18n";
import { setPluralLocale } from "../i18n/interpolate";

vi.mock("../features/chat/components/sidebar/ChatList", () => ({ ChatList: () => null }));
vi.mock("../features/chat/components/sidebar/ChatSearch", () => ({ ChatSearch: () => null }));
vi.mock("../features/chat/components/sidebar/ChatSidebarDividers", () => ({
    ActivityDivider: () => null,
}));
vi.mock("../features/chat/components/sidebar/GMTagFilterRow", () => ({
    GMTagFilterRow: () => null,
}));
vi.mock("../features/chat/components/modals/ModalCreateGM", () => ({ ModalCreateGM: () => null }));
vi.mock("../features/chat/components/modals/ModalCreateMDM", () => ({
    ModalCreateMDM: () => null,
}));
vi.mock("../features/chat/components/modals/ModalJoinGM", () => ({ ModalJoinGM: () => null }));
vi.mock("../features/chat/components/modals/ModalRecentlyDeletedChats", () => ({
    ModalRecentlyDeletedChats: (p: { open: boolean; teamId: string }) =>
        p.open ? <div data-team={p.teamId} data-testid="recently-deleted" /> : null,
}));
vi.mock("../hooks/common/personalGMTagsState", () => ({
    usePersonalGMTags: () => ({ tags: [], assignmentsByChannelId: {} }),
}));
vi.mock("../features/chat/hooks/useMarkFilteredActivityRead", () => ({
    useMarkFilteredActivityRead: () => ({ markFilteredAsRead: vi.fn() }),
}));
vi.mock("../features/chat/hooks/useWarmRecentChannels", () => ({
    useWarmRecentChannels: () => undefined,
}));

const WORDS: Record<Locale, [string, string]> = {
    en: ["1 unread chat", "3 unread chats"],
    ja: ["未読チャット 1件", "未読チャット 3件"],
    zh: ["1 个未读聊天", "3 个未读聊天"],
    es: ["1 chat sin leer", "3 chats sin leer"],
    fr: ["1 discussion non lue", "3 discussions non lues"],
    hi: ["1 अनरीड चैट", "3 अनरीड चैट"],
    ar: ["1 محادثة غير مقروءة", "3 محادثات غير مقروءة"],
};
const LOCALES = Object.keys(WORDS) as Locale[];

const renderSidebar = (unReadChatCounts: Record<number, number>) =>
    render(
        <CssVarsProvider>
            <ChatSidebar
                chatRouting={{ navigateToChatType: vi.fn() } as never}
                incompleteTodoCount={0}
                isToDoVisible={false}
                myself={{ userId: "u-1", teamId: "t-1" } as never}
                setIsToDoVisible={vi.fn()}
                setMyself={vi.fn()}
                socket={null}
                usePM={{} as never}
                useTEM={{} as never}
                useTM={{} as never}
                useUISM={{} as never}
                useCM={
                    {
                        activityMessages: [],
                        allChats: [],
                        currentChatPaneType: 1,
                        flaggedMessages: [],
                        funcSetPastFlaggedMessages: vi.fn(),
                        unReadActivityMessageCounts: 0,
                        unReadChatCounts,
                    } as never
                }
            />
        </CssVarsProvider>
    );

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

afterEach(() => {
    cleanup();
    setPluralLocale("en");
});

describe("the chat sidebar's unread line", () => {
    it.each(LOCALES)("counts chats in %s", (locale) => {
        setPluralLocale(locale);
        const line = getMessages(locale).chat.sidebar.unreadCount;
        expect([fmt(line, { count: 1 }), fmt(line, { count: 3 })]).toEqual(WORDS[locale]);
    });

    it("has Arabic's own forms for two and eleven", () => {
        setPluralLocale("ar");
        const line = getMessages("ar").chat.sidebar.unreadCount;
        expect(fmt(line, { count: 2 })).toBe("محادثتان غير مقروءتين");
        expect(fmt(line, { count: 11 })).toBe("11 محادثة غير مقروءة");
    });

    it("adds up the unread chats of every kind", () => {
        renderSidebar({ 1: 1, 2: 1, 3: 1 });
        expect(screen.getByText("3 unread chats")).toBeTruthy();
    });
});
