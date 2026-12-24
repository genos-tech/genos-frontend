/**
 * MIP-3695: the drag-and-drop library removes its screen reader element on a timer after it
 * unmounts, and reads `document.body` there. The shared setup lets that timer run after each test,
 * so it never fires once a file's page is gone.
 */
import { DragDropContext } from "@hello-pangea/dnd";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const announcers = () => document.querySelectorAll('[id^="rfd-announcement-"]');
const mount = () =>
    render(
        <DragDropContext onDragEnd={() => {}}>
            <div />
        </DragDropContext>
    );

// The tests run in order: each one looks at what the one before it left behind.
describe("a drag context after its test", () => {
    it("is on the page while mounted", () => {
        mount();
        expect(announcers()).toHaveLength(1);
    });

    it("has nothing left to run", () => {
        expect(announcers()).toHaveLength(0);
    });

    it("is unmounted under a faked clock", () => {
        mount();
        vi.useFakeTimers();
    });

    it("does not leave the next test waiting on that clock", () => {
        vi.useRealTimers();
    });
});
