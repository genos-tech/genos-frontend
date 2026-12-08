/**
 * MIP-3025: the chat sidebar's search box kept the list of its first opening for as long as the
 * sidebar stayed mounted (`!open` read `window.open`), so a person who joined, or a group chat
 * made since, was missing until a reload; and an empty answer left the spinner turning forever.
 *
 * The same two defects the note search boxes had (MIP-2478); the cases mirror
 * `noteSearchBoxesMIP2478.test.tsx`. That the load runs once per opening, with the token of that
 * moment, is held by `ChatAndHomeEffectsStayPutLint.test.tsx`.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatSearch } from "../features/chat/components/sidebar/ChatSearch";
import type { SearchListProps } from "../types/chat";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../services/channel/channelService", () => ({ channelService: {} }));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../components/ui/avatars/GMAvatar", () => ({ GMAvatar: () => null }));

const load = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock("../features/chat/services/loadChatSearchList", () => ({ loadSearchList: load }));

const person = (userId: string, name: string): SearchListProps => ({
    type: "People",
    name,
    userId,
});
const group = (channelId: string, name: string): SearchListProps => ({
    type: "Group",
    name,
    channelId,
    isJoined: true,
});

const settle = () => act(async () => void (await Promise.resolve()));
const names = () => screen.queryAllByRole("option").map((option) => option.textContent);
const spinning = () => screen.queryByRole("progressbar") !== null;

const view = (open: boolean) => (
    <CssVarsProvider>
        <ChatSearch
            myself={{ userId: "me", teamId: "t1" } as never}
            openSearchBox={open}
            setMyself={() => {}}
            setOpenJoinGM={() => {}}
            setOpenSearchBox={() => {}}
            socket={null}
            useCM={{ allChats: [] } as never}
            useTEM={{ teamMemberProfiles: {} } as never}
            useUISM={{} as never}
        />
    </CssVarsProvider>
);

beforeEach(() => load.mockReset());
afterEach(cleanup);

describe("the chat sidebar search box", () => {
    it("asks again each time it is opened, so what is new since shows", async () => {
        load.mockResolvedValueOnce([person("a", "Ann")]);
        load.mockResolvedValueOnce([person("a", "Ann"), person("b", "Bo"), group("g1", "Launch")]);
        const { rerender } = render(view(true));
        await settle();
        expect(names()).toEqual(["Ann"]);

        rerender(view(false));
        rerender(view(true));
        await settle();
        // Grouped by type, groups first.
        expect(names()).toEqual(["Launch", "Ann", "Bo"]);
        expect(load).toHaveBeenCalledTimes(2);
    });

    it("drops the list when it is closed: a reopening never shows the old one", async () => {
        load.mockResolvedValueOnce([person("a", "Ann")]);
        load.mockReturnValueOnce(new Promise(() => {}));
        const { rerender } = render(view(true));
        await settle();
        expect(names()).toEqual(["Ann"]);

        rerender(view(false));
        rerender(view(true));
        await settle();
        expect(names()).toEqual([]);
        expect(spinning()).toBe(true);
    });

    it("drops a late answer that arrives after it was closed", async () => {
        let answerFirst: (list: SearchListProps[]) => void = () => {};
        load.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
        load.mockResolvedValueOnce([person("b", "From the second opening")]);
        const { rerender } = render(view(true));
        rerender(view(false));
        rerender(view(true));
        await settle();
        await act(async () => answerFirst([person("a", "From the first opening")]));
        expect(names()).toEqual(["From the second opening"]);
    });

    it("shows nothing and does not ask while it is closed", async () => {
        load.mockResolvedValue([person("a", "Ann")]);
        render(view(false));
        await settle();
        expect(load).not.toHaveBeenCalled();
        expect(names()).toEqual([]);
        expect(spinning()).toBe(false);
    });

    it.each([
        ["an empty answer", []],
        ["a failed load (the loader answers [] for any failure)", []],
    ])("stops spinning after %s, and asks again on the next opening", async (_, answer) => {
        load.mockResolvedValue(answer);
        const { rerender } = render(view(true));
        await settle();
        expect(spinning()).toBe(false);
        expect(load).toHaveBeenCalledTimes(1);

        rerender(view(false));
        rerender(view(true));
        await settle();
        expect(load).toHaveBeenCalledTimes(2);
        expect(spinning()).toBe(false);
    });

    it("spins while the first answer is on its way", async () => {
        load.mockReturnValueOnce(new Promise(() => {}));
        render(view(true));
        await settle();
        expect(spinning()).toBe(true);
    });
});
