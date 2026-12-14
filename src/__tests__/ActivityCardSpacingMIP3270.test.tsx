/**
 * MIP-3270: on an activity card the chips touched the avatar. The header spaced its parts
 * with margins, and the chips sit in a `display: contents` box, which has no margin.
 * jsdom lays nothing out, so this asserts HOW the parts are spaced: by the parent's gap.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActivityHeader } from "../features/chat/components/sidebar/activity/ActivityHeader";

vi.mock("../features/chat/components/sidebar/activity/ActivityAvatar", () => ({
    ActivityAvatar: () => <span data-testid="avatar" />,
}));

afterEach(cleanup);

const header = (activity: object) =>
    render(
        <CssVarsProvider>
            <ActivityHeader
                chatTypeLookup={{ 2: "GM", 3: "PM" }}
                isYou={false}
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

/** The chips' own row, and the row holding the avatar (the `contents` box is between them). */
const rows = (chipText: string) => {
    const chips = screen.getByText(chipText).parentElement!;
    const left = screen.getByTestId("avatar").parentElement!.parentElement!;
    expect(left.contains(chips)).toBe(true);
    return { chips, left };
};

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
        const { chips, left } = rows("MIP-3269");
        expect(getComputedStyle(left).gap).not.toBe("");
        // Chips that wrap to a second line are spaced from the first too.
        expect(getComputedStyle(chips).gap).not.toBe("");
    });

    it("spaces a chat title from its first chip", () => {
        header({ chatType: 2 });
        expect(screen.getByText("Design room")).toBeInTheDocument();
        const { chips, left } = rows("GM");
        expect(getComputedStyle(left).gap).not.toBe("");
        expect(getComputedStyle(chips).gap).not.toBe("");
    });
});
