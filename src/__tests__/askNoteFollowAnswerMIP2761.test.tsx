// MIP-2761: Ask Note follows the answer while it streams, until the reader scrolls up.
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFollowAnswer } from "../features/agentQA/useFollowAnswer";

let grow: () => void = () => {};

const Harness = ({ streaming }: { streaming: boolean }) => {
    const ref = useFollowAnswer(streaming);
    return (
        <div data-testid="scroller" style={{ overflowY: "auto" }}>
            <div ref={ref}>answer</div>
        </div>
    );
};

const setup = (streaming = true) => {
    const view = render(<Harness streaming={false} />);
    const el = view.getByTestId("scroller");
    let height = 1000;
    let top = 0;
    Object.defineProperties(el, {
        clientHeight: { get: () => 200 },
        scrollHeight: { get: () => height },
        scrollTop: {
            get: () => top,
            set: (v: number) => {
                top = Math.max(0, Math.min(v, height - 200));
            },
        },
    });
    if (streaming) view.rerender(<Harness streaming />);
    const scrollTo = (v: number) =>
        act(() => {
            el.scrollTop = v;
            el.dispatchEvent(new Event("scroll"));
        });
    const addText = () =>
        act(() => {
            height += 100;
            grow();
        });
    scrollTo(el.scrollTop);
    return { view, el, scrollTo, addText, bottom: () => height - 200 };
};

describe("useFollowAnswer", () => {
    beforeEach(() => {
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(callback: () => void) {
                    grow = callback;
                }
                observe() {}
                disconnect() {}
            }
        );
    });
    afterEach(() => vi.unstubAllGlobals());

    it("stays at the end while the answer grows", () => {
        const { el, addText, bottom } = setup();
        addText();
        addText();
        expect(el.scrollTop).toBe(bottom());
    });

    it("stops when the reader scrolls up, and resumes at the bottom", () => {
        const { el, scrollTo, addText, bottom } = setup();
        addText();
        scrollTo(300);
        addText();
        expect(el.scrollTop).toBe(300);

        scrollTo(bottom() - 10);
        addText();
        expect(el.scrollTop).toBe(bottom());
    });

    it("does not move when nothing is streaming", () => {
        const { el, addText } = setup(false);
        addText();
        expect(el.scrollTop).toBe(0);
    });

    it("follows the next answer even after the reader left the last one", () => {
        const { view, el, scrollTo, bottom } = setup();
        scrollTo(100);
        view.rerender(<Harness streaming={false} />);
        expect(el.scrollTop).toBe(100);
        view.rerender(<Harness streaming />);
        expect(el.scrollTop).toBe(bottom());
    });
});
