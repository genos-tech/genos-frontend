// MIP-2814: the time gives way to the name on a narrow chat row.
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChatListItemMeta } from "../features/chat/components/sidebar/ChatListItemActions";
import { AllChatProps } from "../types/chat";
import { extractShortTime } from "../utils/dateUtils";

const minutesAgo = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString().replace("T", " ").slice(0, 19);

describe("extractShortTime", () => {
    it("is only the clock today", () => {
        expect(extractShortTime(minutesAgo(0))).toMatch(/^\d{2}:\d{2}$/);
    });

    it("drops the clock on an older day", () => {
        expect(extractShortTime(minutesAgo(10))).not.toContain(":");
    });
});

describe("ChatListItemMeta", () => {
    it("carries both forms of the time for the row width to choose from", () => {
        const sent = minutesAgo(10);
        const chat = {
            latestMessage: { tsSent: sent, messageId: 1 },
            lastReadMessageId: "1",
        } as unknown as AllChatProps;
        render(<ChatListItemMeta chat={chat} />);
        expect(screen.getByText(extractShortTime(sent))).toBeTruthy();
        expect(screen.getByText(new RegExp(`^${extractShortTime(sent)}, `))).toBeTruthy();
    });
});
