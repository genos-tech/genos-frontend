/**
 * MIP-4140: a chat's name in the list always starts with its first letter. The box that cuts it off
 * must not be one that can be scrolled sideways. jsdom lays nothing out, so this reads the CSS; the
 * scroll itself was checked in Chrome.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cssOf } from "./utils/cssOf";

import { ChatListItemTitle } from "../features/chat/components/sidebar/ChatListItemTitle";
import type { AllChatProps } from "../types/chat";

vi.mock("../features/huddle/HuddleListMarker", () => ({ HuddleListMarker: () => null }));
vi.mock("../features/chat/components/sidebar/ChatListItemTags", () => ({
    ChatListItemTags: () => null,
}));

afterEach(cleanup);

describe("the chat's name in the chat list", () => {
    it("is cut off by clipping, which cannot be scrolled", () => {
        render(
            <CssVarsProvider>
                <ChatListItemTitle
                    isYou={false}
                    myself={{ userId: "u1" } as never}
                    useTEM={{ teamMemberProfiles: {} } as never}
                    chat={
                        {
                            chatId: "c1",
                            chatType: 2,
                            chatName: "general · Product & Design",
                            dmPartnerUser: { userId: "" },
                        } as unknown as AllChatProps
                    }
                />
            </CssVarsProvider>
        );
        const box = screen.getByText("general · Product & Design").parentElement as HTMLElement;
        const css = cssOf(box).replace(/\s+/g, "");
        // `hidden` first, then `clip` where the browser has it (the helper drops the @supports).
        expect(css).toContain("overflow:hidden");
        expect(css).toContain("{overflow:clip;}");
        expect(css).toContain("text-overflow:ellipsis");
    });
});
