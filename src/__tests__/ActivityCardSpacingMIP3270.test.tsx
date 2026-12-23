/**
 * MIP-3270: on an activity card the chips touched the avatar, because the header spaced its
 * parts with margins. MIP-3271: beside a title they stacked one per line. The header is now
 * one grid, spaced by its gaps. jsdom lays nothing out, so this asserts the grid's rules.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActivityHeader } from "../features/chat/components/sidebar/activity/ActivityHeader";
import { ChatListItemForFlagMessages } from "../features/chat/components/sidebar/chatListItemForFlagMessages";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/chat/hooks/useMessageReminder", () => ({ useMessageReminder: () => null }));
vi.mock("../services/channel/channelService", () => ({ channelService: {} }));
vi.mock("../features/chat/components/sidebar/activity/ActivityAvatar", () => ({
    ActivityAvatar: () => <span data-testid="avatar" />,
}));

afterEach(cleanup);

const NO_GAP = /^(0(px)?)?$/;

const header = (activity: object, isYou = false) =>
    render(
        <CssVarsProvider>
            <ActivityHeader
                chatTypeLookup={{ 1: "DM", 2: "GM", 3: "PM" }}
                isYou={isYou}
                myself={{ userId: "me" } as never}
                setMyself={() => {}}
                socket={null}
                useCM={{ allChats: [] } as never}
                useTEM={{} as never}
                useUISM={{} as never}
                activity={
                    {
                        activityType: 3,
                        chatId: "c1",
                        chatName: "Design room",
                        isRead: true,
                        taskId: 0,
                        tsSent: "2026-12-14T02:12:00Z",
                        ...activity,
                    } as never
                }
            />
        </CssVarsProvider>
    );

/** The chips' own row, and the header grid that holds it beside the avatar. */
const rows = (chipText: string) => {
    const chips = screen.getByText(chipText).parentElement!;
    const grid = screen.getByTestId("avatar").parentElement!.parentElement!;
    expect(grid.contains(chips)).toBe(true);
    return { chips, grid };
};

/** A grid placement, without the spaces the CSS may or may not keep around "/". */
const placed = (el: Element, property: "grid-column" | "grid-row") =>
    getComputedStyle(el)
        .getPropertyValue(property)
        .replace(/\s*\/\s*/, "/");

/** Where the chips' box sits in the header's grid. */
const cell = (chips: HTMLElement) => ({
    column: placed(chips.parentElement!, "grid-column"),
    row: placed(chips.parentElement!, "grid-row"),
});

describe("activity card header spacing", () => {
    it.each([
        ["a task comment made through Claude", { viaApp: "claude" }],
        ["a task comment typed in Genos", {}],
    ])("spaces the avatar from the task id chip on %s", (_, extra) => {
        header({
            chatType: 3,
            displayId: "MIP-3269",
            isTaskComment: true,
            taskId: 5133,
            ...extra,
        });
        const { chips, grid } = rows("MIP-3269");
        expect(getComputedStyle(grid).getPropertyValue("column-gap")).not.toMatch(NO_GAP);
        // Chips that wrap to a second line are spaced from the first too.
        expect(getComputedStyle(chips).gap).not.toMatch(NO_GAP);
    });

    it("spaces a chat title from its first chip", () => {
        header({ chatType: 2 });
        expect(screen.getByText("Design room")).toBeInTheDocument();
        const { chips, grid } = rows("GM");
        expect(getComputedStyle(grid).getPropertyValue("column-gap")).not.toMatch(NO_GAP);
        expect(getComputedStyle(chips).gap).not.toMatch(NO_GAP);
    });

    it("leaves one gap, not two, when the chat has no name yet", () => {
        header({ chatName: "?", chatType: 2 });
        const { chips, grid } = rows("GM");
        expect(chips.parentElement!.previousElementSibling).toBe(
            screen.getByTestId("avatar").parentElement
        );
        // Avatar, chips, time: and the chips stay on the first line.
        expect(grid.children).toHaveLength(3);
        expect(cell(chips).row).toBe("1");
    });
});

// MIP-3271: beside a title the chips stacked one per line, so they get a line of their own.
describe("where an activity card puts its chips", () => {
    it('gives your own DM no title of just "(you)" while its name is unknown', () => {
        header({ chatName: "?", chatType: 1 }, true);
        expect(screen.queryByText(/\(you\)/)).toBeNull();
    });

    it.each([
        ["a group mention", { chatType: 2 }, "GM"],
        ["a task body mention", { chatType: 5, displayId: "MIP-3269", taskId: 5133 }, "MIP-3269"],
    ])("goes under the title and time on %s", (_, activity, chipText) => {
        header(activity);
        const { chips } = rows(chipText);
        expect(cell(chips)).toEqual({ column: "2/-1", row: "2" });
        // The chips are under the title, so the space between them is the gap between rows.
        const grid = chips.parentElement!.parentElement!;
        expect(getComputedStyle(grid).getPropertyValue("row-gap")).not.toMatch(NO_GAP);
        const avatar = screen.getByTestId("avatar").parentElement!;
        expect(placed(avatar, "grid-row")).toBe("1/span 2");
    });

    it("stays beside the avatar on a card with no title", () => {
        header({ chatType: 3, displayId: "MIP-3269", isTaskComment: true, taskId: 5133 });
        expect(cell(rows("MIP-3269").chips)).toEqual({ column: "2", row: "1" });
    });
});

describe("flagged card header with long names", () => {
    it("cuts the name and the chips instead of pushing the time away", () => {
        render(
            <MemoryRouter>
                <CssVarsProvider>
                    <ChatListItemForFlagMessages
                        myself={{ userId: "me" } as never}
                        selectedFlaggedMessageId=""
                        setCurrentProject={() => {}}
                        setMyself={() => {}}
                        setSelectedFlaggedMessageId={() => {}}
                        socket={null}
                        useCM={{ allChats: [] } as never}
                        useTEM={{} as never}
                        useTM={{} as never}
                        useUISM={{} as never}
                        viewMode="active"
                        flaggedMessage={
                            {
                                chatId: "c1",
                                chatName: "A very long project name indeed",
                                chatType: 3,
                                contentText: "Please review",
                                dmPartnerUser: { userId: "", userName: "" },
                                flaggedMessageId: "f1",
                                messageId: "m1",
                                sender: { userId: "u2", username: "Ken" },
                                taskId: 0,
                                threadId: 0,
                                tsSent: "2026-12-14T02:12:00Z",
                            } as never
                        }
                    />
                </CssVarsProvider>
            </MemoryRouter>
        );
        const chip = screen.getByText("A very long project name indeed").closest(".MuiChip-root")!;
        expect(getComputedStyle(chip).maxWidth).toBe("100%");
        expect(getComputedStyle(chip).minWidth).toMatch(/^0(px)?$/);
        const time = screen.getByText(/:12$/).parentElement!;
        expect(getComputedStyle(time).flexShrink).toBe("0");
    });
});
