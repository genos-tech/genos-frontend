/**
 * The project chat's filter button sits in the chat header (MIP-3053): on the desktop and the
 * phone layout, for a project chat only, and nowhere else.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MainChatPaneHeader } from "../features/chat/components/headers/MainChatPaneHeader";
import type { ChatProps } from "../types/chat";

const mobile = vi.hoisted(() => ({ value: false }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => mobile.value }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../context/CalendarModalContext", () => ({ useCalendarModal: () => null }));
vi.mock("../i18n", async () => {
    const { en } = await import("../i18n/locales/en");
    return { useTranslation: () => ({ t: en }) };
});
vi.mock("../features/chat/components/headers/HeaderUserName", () => ({
    HeaderUserName: () => <span>Partner</span>,
}));
vi.mock("../features/chat/components/modals/ModalAddMembers", () => ({
    ModalAddMembers: () => null,
}));
vi.mock("../features/chat/components/modals/ModalShareMeetLink", () => ({
    ModalShareMeetLink: () => null,
}));
vi.mock("../features/chat/hooks/useMarkAllChatActivityRead", () => ({
    useMarkAllChatActivityRead: () => ({ markAllAsRead: vi.fn() }),
}));
vi.mock("../services/notifications/MuteToggleButton", () => ({
    MuteToggleButton: () => <button aria-label="Mute notifications" />,
    MuteMenuItem: () => <li role="menuitem">Mute in menu</li>,
}));

afterEach(cleanup);

const renderHeader = (chatType: number, withSlot = true) => {
    const props = {
        chat: {
            chatId: "c1",
            chatName: "",
            chatType,
            dmPartnerUser: { userId: "other" },
            messages: [],
        },
        incompleteTodoCount: 0,
        isToDoVisible: false,
        myself: { userId: "me" },
        setIsToDoVisible: vi.fn(),
        setMyself: vi.fn(),
        socket: null,
        useCM: { allChats: [], isSubChatVisible: false, activityMessages: [] },
        useTEM: { teamMemberProfiles: [] },
        useTM: {},
        useUISM: {},
        filterSlot: withSlot ? <button aria-label="Filter cards" /> : undefined,
    } as unknown as React.ComponentProps<typeof MainChatPaneHeader> & { chat: ChatProps };
    render(
        <CssVarsProvider>
            <MainChatPaneHeader {...props} />
        </CssVarsProvider>
    );
};

describe.each([
    ["desktop", false],
    ["phone", true],
])("the %s header", (_name, isMobile) => {
    it("shows the filter in a project chat", () => {
        mobile.value = isMobile;
        renderHeader(3);
        expect(screen.getByRole("button", { name: "Filter cards" })).toBeTruthy();
    });

    it("shows nothing in a project chat that was given no filter", () => {
        mobile.value = isMobile;
        renderHeader(3, false);
        expect(screen.queryByRole("button", { name: "Filter cards" })).toBeNull();
    });

    it("never shows it in another kind of chat, even if one were passed", () => {
        mobile.value = isMobile;
        for (const kind of [1, 2, 4]) {
            renderHeader(kind);
            expect(
                screen.queryByRole("button", { name: "Filter cards" }),
                `type ${kind}`
            ).toBeNull();
            cleanup();
        }
    });
});
