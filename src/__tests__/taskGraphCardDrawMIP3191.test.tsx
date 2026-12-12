/**
 * MIP-3191: what a graph card leaves out of its first drawing (with hundreds of cards it was
 * most of the wait) and when it arrives. Tooltips wait for the mouse; the status dropdown
 * waits for its first press. jsdom has no hover media query, so each case says what it is.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { TaskNodeView } from "../features/tasks/diagram/components/TaskNodeCard";
import { TaskNodeData } from "../features/tasks/diagram/types";
import type { UserProps } from "../types/admin";

vi.mock("@xyflow/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@xyflow/react")>()),
    Handle: () => null,
}));

const NOOP = () => {};
const hover = (canHover: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(hover: hover)" && canHover,
        media: query,
        addEventListener: NOOP,
        removeEventListener: NOOP,
        addListener: NOOP,
        removeListener: NOOP,
    }));

const data = {
    task: { id: "1", displayId: "GEN-1", title: "Draw me", status: "Open", projectId: 1 },
    onChange: vi.fn(),
    onAddSubtask: NOOP,
    onDelete: NOOP,
    onOpenPreview: NOOP,
} as unknown as TaskNodeData;

const draw = () =>
    render(
        <AvatarContextProvider
            value={{
                myself: { userId: "me", userName: "Me" } as unknown as UserProps,
                setMyself: NOOP,
                teamMemberProfiles: {},
                setTeamMemberProfiles: NOOP,
                socket: null,
                useCM: {} as never,
                useUISM: {} as never,
            }}
        >
            <CssVarsProvider>
                <TaskNodeView data={data} withHandles />
            </CssVarsProvider>
        </AvatarContextProvider>
    );

const addButton = () => screen.getByRole("button", { name: "Add sub-task" });
const enter = (pointerType: string) =>
    // jsdom drops `pointerType` from a synthesized event's options.
    fireEvent(
        screen.getByTestId("task-card"),
        Object.assign(new MouseEvent("pointerover", { bubbles: true }), { pointerType })
    );
const tooltipAfterHover = async () => {
    vi.useFakeTimers();
    fireEvent.mouseOver(addButton());
    await act(() => vi.advanceTimersByTimeAsync(1000));
    return screen.queryByRole("tooltip");
};

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("tooltips of a graph card", () => {
    it("are not mounted until the mouse reaches the card, and every control keeps its name", async () => {
        hover(true);
        draw();
        expect(addButton()).toBeTruthy();
        expect(screen.getByRole("button", { name: "Open task" })).toBeTruthy();
        expect(await tooltipAfterHover()).toBeNull();

        enter("mouse");
        expect((await tooltipAfterHover())?.textContent).toBe("Add sub-task");
    });

    it("stay held for a finger, whose press is already under way", async () => {
        hover(true);
        draw();
        const button = addButton();
        enter("touch");
        expect(addButton()).toBe(button);
    });

    it("are mounted from the start where nothing can hover", async () => {
        hover(false);
        draw();
        expect((await tooltipAfterHover())?.textContent).toBe("Add sub-task");
    });

    it("do not arrive while the title is being renamed", () => {
        hover(true);
        draw();
        fireEvent.doubleClick(screen.getByText("Draw me"));
        const field = screen.getByDisplayValue("Draw me");
        fireEvent.change(field, { target: { value: "Half typed" } });
        enter("mouse");
        expect(screen.getByDisplayValue("Half typed")).toBe(field);
    });
});

describe("status menu of a graph card", () => {
    it("is a plain button until pressed, then opens with focus in the menu", async () => {
        hover(true);
        draw();
        const trigger = () => document.querySelector("button[aria-haspopup=menu]") as HTMLElement;
        expect(trigger().getAttribute("tabindex")).toBe("-1");
        expect(screen.queryByRole("menu")).toBeNull();

        await act(async () => {
            fireEvent.click(trigger());
        });
        const menu = screen.getByRole("menu");
        expect(menu.contains(document.activeElement)).toBe(true);
        expect(trigger().getAttribute("aria-expanded")).toBe("true");
        // The dropdown brings a new button: still out of the Tab order.
        expect(trigger().getAttribute("tabindex")).toBe("-1");

        await act(async () => {
            fireEvent.click(screen.getByRole("menuitem", { name: "WIP" }));
        });
        expect(data.onChange).toHaveBeenCalledWith(expect.objectContaining({ status: "WIP" }));
    });
});
