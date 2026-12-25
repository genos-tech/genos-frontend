// MIP-3743: a long project drew every card at once, seconds of work on a phone.
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MobileTaskList } from "../features/tasks/MobileTaskList";

vi.mock("../features/tasks/components/card", () => ({
    TaskCard: ({ task }: { task: { title: string } }) => <div data-card>{task.title}</div>,
}));

const tasks = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
        id: String(i + 1),
        title: `Task ${i + 1}`,
        projectId: 1,
        parentTaskId: null,
        milestoneId: null,
        isMilestone: false,
        status: "Open",
    }));

const list = (count: number) => {
    const usePM = { currentProject: { projectId: 1 } };
    const useTM = {
        allTasks: tasks(count),
        tableMilestoneFilterId: null,
        isLoadingTasks: false,
        ensureProjectStatuses: vi.fn(),
    };
    const { container } = render(<MobileTaskList usePM={usePM as never} useTM={useTM as never} />);
    return {
        cards: () => container.querySelectorAll("[data-card]").length,
        scroller: () => container.firstElementChild as HTMLElement,
    };
};

// jsdom lays nothing out: cards 100 px tall in a screen 800 px tall.
const sizes = {
    scrollHeight(this: HTMLElement) {
        return 100 * this.querySelectorAll("[data-card]").length;
    },
    clientHeight: () => 800,
};
beforeEach(() => {
    for (const [name, get] of Object.entries(sizes))
        Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
});
afterEach(() => {
    for (const name of Object.keys(sizes))
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
});

describe("MobileTaskList with many tasks", () => {
    it("draws the first cards, and more when scrolled near the end", () => {
        const { cards, scroller } = list(200);
        expect(cards()).toBe(40);
        fireEvent.scroll(scroller(), { target: { scrollTop: 10 } });
        expect(cards()).toBe(40);
        fireEvent.scroll(scroller(), { target: { scrollTop: 2_700 } });
        expect(cards()).toBe(80);
    });

    it("draws a short list whole", () => {
        expect(list(60).cards()).toBe(60);
    });
});
