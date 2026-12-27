/**
 * MIP-4148: a linked comment is brought onto the screen by moving what scrolls around the list,
 * once. jsdom has no layout, so the boxes say where they are; the real layout was checked in a
 * browser.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRevealFocusedComment } from "../features/tasks/hooks/taskCommentHooks";
import type { TaskCommentProps } from "../types/tasks";

const comments = (taskId: number) => [{ taskId, commentId: 3 }] as unknown as TaskCommentProps[];

const rect = (top: number, height: number) =>
    ({ top, height, bottom: top + height }) as unknown as DOMRect;

/** page (scrolls) > list > the focused row, `rowTop` px down a page 800 px high. */
const pageWithRow = (rowTop: number) => {
    const page = document.createElement("div");
    page.style.overflowY = "auto";
    Object.defineProperties(page, {
        scrollHeight: { value: 4000 },
        clientHeight: { value: 800 },
    });
    const scrollBy = vi.fn();
    page.scrollBy = scrollBy;
    page.getBoundingClientRect = () => rect(0, 800);
    const list = document.createElement("div");
    const row = document.createElement("div");
    row.setAttribute("data-comment-focused", "true");
    row.getBoundingClientRect = () => rect(rowTop, 100);
    list.appendChild(row);
    page.appendChild(list);
    document.body.appendChild(page);
    return { page, list, scrollBy };
};

const follow = (
    list: HTMLElement,
    taskId = 42,
    revealed = { current: undefined as string | undefined }
) =>
    renderHook(
        (p: { rows: TaskCommentProps[]; focused: number | undefined }) =>
            useRevealFocusedComment({ current: list }, p.rows, p.focused, revealed),
        { initialProps: { rows: comments(taskId), focused: 3 as number | undefined } }
    );

const wait = () => act(() => void vi.advanceTimersByTime(5000));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
});

describe("a linked comment on a task page (MIP-4148)", () => {
    it("is brought to the middle of the page, once", () => {
        const { list, scrollBy } = pageWithRow(2090);
        const view = follow(list);
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(1);
        expect(scrollBy.mock.calls[0][0]).toMatchObject({ top: 2090 - 350 });
        // A new comment or a reaction hands over a new list: the reader is not pulled back.
        view.rerender({ rows: comments(42), focused: 3 });
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(1);
    });

    it("leaves the page alone when the comment is already in view", () => {
        const { list, scrollBy } = pageWithRow(300);
        follow(list);
        wait();
        expect(scrollBy).not.toHaveBeenCalled();
    });

    it("moves again for the same number on another task, and after the link was left", () => {
        const { list, scrollBy } = pageWithRow(2090);
        const view = follow(list);
        wait();
        view.rerender({ rows: comments(43), focused: 3 });
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(2);
        view.rerender({ rows: comments(43), focused: undefined });
        view.rerender({ rows: comments(43), focused: 3 });
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(3);
    });

    it("does not move again when the list comes back with its tab", () => {
        const { list, scrollBy } = pageWithRow(2090);
        const revealed = { current: undefined as string | undefined };
        const first = follow(list, 42, revealed);
        wait();
        first.unmount();
        follow(list, 42, revealed);
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(1);
    });

    it("stays for a comment the person clicked", () => {
        const { list, scrollBy } = pageWithRow(750);
        follow(list, 42, { current: "task-comment:42:3" });
        wait();
        expect(scrollBy).not.toHaveBeenCalled();
    });

    it("gives way to a scroll key", () => {
        const { list, scrollBy } = pageWithRow(2090);
        follow(list);
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }));
        wait();
        expect(scrollBy).not.toHaveBeenCalled();
    });

    it.each(["wheel", "touchmove", "pointerdown"])(
        "gives way to a person who scrolls first (%s)",
        (type) => {
            const { page, list, scrollBy } = pageWithRow(2090);
            follow(list);
            page.dispatchEvent(new Event(type, { bubbles: true }));
            wait();
            expect(scrollBy).not.toHaveBeenCalled();
        }
    );

    it("is not stopped by scrolling somewhere else on the screen", () => {
        const { list, scrollBy } = pageWithRow(2090);
        follow(list);
        document.body.dispatchEvent(new Event("wheel", { bubbles: true }));
        wait();
        expect(scrollBy).toHaveBeenCalledTimes(1);
    });
});
