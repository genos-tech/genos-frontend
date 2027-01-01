/** The phone app's top bar, filled by the page it shows (MIP-3842). */
import { createElement, type ReactNode } from "react";
import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ModalFrame } from "../components/ui/modal/ModalFrame";
import {
    BarScope,
    barSections,
    copyLink,
    hasAppBar,
    resetAppBar,
    useAppBar,
    useNoteInAppBar,
    type BarMessage,
    type BarPart,
} from "../features/webPart/appBar";
import { enterWebPart, FROM_APP_EVENT, startVisit } from "../features/webPart/webPart";
import { readWebPartAddress } from "../features/webPart/webPartAddress";

const said: { type: string; [key: string]: unknown }[] = [];
const startApp = () => {
    window.ReactNativeWebView = { postMessage: (message) => said.push(JSON.parse(message)) };
};
const bars = () => said.filter((message) => message.type === "bar") as unknown as BarMessage[];
const tap = (id: string) =>
    window.dispatchEvent(
        new MessageEvent(FROM_APP_EVENT, { data: JSON.stringify({ type: "bar-action", id }) })
    );
const turn = () => act(async () => {});

beforeEach(() => {
    said.length = 0;
    sessionStorage.clear();
    resetAppBar();
    startApp();
});
afterEach(() => {
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
});

const part = (
    onPress = () => {},
    extra: Partial<BarPart> = {}
): BarPart & { buttons: NonNullable<BarPart["buttons"]> } => ({
    buttons: [{ id: "ask", label: "Ask", icon: "ai", onPress }],
    ...extra,
});

describe("who gets a bar", () => {
    it("only an app that says so in the address", () => {
        expect(readWebPartAddress("/app/workspace/settings", "?bar=1&lang=ja", "")?.appBar).toBe(
            true
        );
        expect(readWebPartAddress("/app/workspace/settings", "?bar=1&x=2", "")?.address).toBe(
            "/workspace/settings?x=2"
        );
        expect(readWebPartAddress("/app/workspace/settings", "", "")?.appBar).toBeUndefined();

        enterWebPart("screen", true);
        expect(hasAppBar()).toBe(true);
        enterWebPart("screen");
        expect(hasAppBar()).toBe(false);
    });

    it("never a browser, even with the mark in storage", async () => {
        enterWebPart("screen", true);
        delete window.ReactNativeWebView;
        expect(hasAppBar()).toBe(false);
        renderHook(() => useAppBar(1, part()));
        await turn();
        expect(said).toEqual([]);
    });

    it("an older app keeps the page's own headers", async () => {
        enterWebPart("screen");
        renderHook(() => useAppBar(1, part()));
        await turn();
        expect(said).toEqual([]);
    });
});

describe("what the bar holds", () => {
    beforeEach(() => enterWebPart("screen", true));

    it("every part, the lowest first, and whatever deletes last", async () => {
        const onPress = () => {};
        renderHook(() => {
            useAppBar(20, {
                title: "Second",
                menu: [[{ id: "wrap", label: "Wrap", icon: "wrap", onPress }]],
            });
            useAppBar(10, {
                title: "First",
                menu: [
                    [
                        { id: "tags", label: "Tags", icon: "tag", onPress },
                        { id: "delete", label: "Delete", icon: "delete", danger: true, onPress },
                    ],
                ],
            });
        });
        await turn();
        expect(bars()).toHaveLength(1);
        expect(bars()[0]?.title).toBe("First");
        expect(bars()[0]?.menu.map((section) => section.map((item) => item.label))).toEqual([
            ["Tags"],
            ["Wrap"],
            ["Delete"],
        ]);
    });

    it("says it again only when something changed, and empties when the part goes", async () => {
        const hook = renderHook(
            ({ badge }) => useAppBar(1, { buttons: [{ ...part().buttons[0]!, badge }] }),
            { initialProps: { badge: 1 } }
        );
        await turn();
        hook.rerender({ badge: 1 });
        await turn();
        expect(bars()).toHaveLength(1);
        hook.rerender({ badge: 2 });
        await turn();
        expect(bars()[1]?.buttons[0]?.badge).toBe(2);
        hook.unmount();
        await turn();
        expect(bars()[2]).toEqual({ type: "bar", title: "", buttons: [], menu: [] });
    });

    it("cuts a label the app would refuse", async () => {
        renderHook(() => useAppBar(1, { title: "x".repeat(300) }));
        await turn();
        expect(bars()[0]?.title).toHaveLength(200);
    });

    it("runs the action that was tapped, with what it does now", async () => {
        const first = vi.fn();
        const now = vi.fn();
        const hook = renderHook(({ onPress }) => useAppBar(1, part(onPress)), {
            initialProps: { onPress: first },
        });
        await turn();
        hook.rerender({ onPress: now });
        const id = bars()[0]!.buttons[0]!.id;
        act(() => void tap(id));
        act(() => void tap("nothing/ask"));
        expect(now).toHaveBeenCalledTimes(1);
        expect(first).not.toHaveBeenCalled();
    });

    it("does nothing for a line that is off", async () => {
        const onPress = vi.fn();
        renderHook(() =>
            useAppBar(1, {
                menu: [
                    [{ id: "owner", label: "Owner", icon: "members", disabled: true, onPress }],
                ],
            })
        );
        await turn();
        act(() => void tap(bars()[0]!.menu[0]![0]!.id));
        expect(onPress).not.toHaveBeenCalled();
    });

    it("splits a menu's items into its groups, leaving out the hidden ones", () => {
        const onClick = () => {};
        const sections = barSections(
            [
                { id: "a", kind: "delete", label: "Delete", danger: true, onClick },
                { id: "b", kind: "copyLink", label: "Copy", onClick },
                { id: "c", kind: "mute", label: "Mute", visible: false, onClick },
            ],
            () => "link"
        );
        expect(sections.map((section) => section.map((item) => item.id))).toEqual([["b"], ["a"]]);
    });

    it("leaves copying to the app", async () => {
        await copyLink("https://genosai.dev/x");
        expect(said).toEqual([{ type: "copy-link", url: "https://genosai.dev/x" }]);
    });
});

describe("the note editors", () => {
    const scoped =
        (active: boolean) =>
        ({ children }: { children: ReactNode }) =>
            createElement(BarScope.Provider, { value: active }, children);

    it("give their buttons to the bar only from the pool, and only the one shown", () => {
        enterWebPart("screen", true);
        const shownIn = (wrapper?: ReturnType<typeof scoped>) =>
            renderHook(() => useNoteInAppBar(), { wrapper }).result.current;
        expect(shownIn()).toEqual({ inBar: false, shown: false });
        expect(shownIn(scoped(true))).toEqual({ inBar: true, shown: true });
        expect(shownIn(scoped(false))).toEqual({ inBar: true, shown: false });
    });
});

describe("a dialog whose title is in the bar", () => {
    it("still has a name, and draws no header", () => {
        const { getByRole, getByText } = render(
            <ModalFrame title="Settings" headerInAppBar open onClose={() => {}}>
                body
            </ModalFrame>
        );
        expect(getByRole("dialog", { name: "Settings" })).toBeTruthy();
        let box: HTMLElement | null = getByText("Settings");
        while (box && getComputedStyle(box).display !== "none") box = box.parentElement;
        expect(box).not.toBeNull();
    });
});

describe("in a view the app keeps (MIP-3847)", () => {
    it("says the bar again for the next page, also when it is the same", async () => {
        enterWebPart("screen", true);
        startVisit(1);
        const first = renderHook(() => useAppBar(1, part()));
        await turn();
        startVisit(2);
        first.unmount();
        await turn();
        renderHook(() => useAppBar(1, part()));
        await turn();
        const last = said.filter((message) => message.type === "bar").at(-1);
        expect(last).toMatchObject({ visit: 2, buttons: [{ label: "Ask" }] });
    });
});
