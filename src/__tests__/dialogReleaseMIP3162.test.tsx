/**
 * Drags inside a dialog (MIP-3162): the frame keeps its events from the React tree that
 * opened it, but a release or a finger's move still reaches `document` and `window`,
 * where React Flow and the note editor listen for the end of a drag.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Position, type EdgeProps } from "@xyflow/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModalFrame } from "../components/ui/modal/ModalFrame";
import { DependencyEdge } from "../features/tasks/diagram/components/DependencyEdge";
import { ViewHint } from "../features/tasks/diagram/views/ViewHint";

vi.mock("@xyflow/react", async (importActual) => ({
    ...(await importActual<object>()),
    BaseEdge: () => null,
}));
vi.mock("../features/tasks/diagram/components/CanvasPortal", () => ({
    CanvasPortal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const RELEASES = ["mouseup", "pointerup", "touchmove", "touchend", "touchcancel"] as const;
const PRESSES = ["mousedown", "pointerdown", "touchstart"] as const;

const heard: string[] = [];
const listen = (e: Event) => heard.push(e.type);

const inDialog = (children: React.ReactNode, behind: (type: string) => void = () => {}) => {
    const hear = (e: { type: string }) => behind(e.type);
    return render(
        <CssVarsProvider>
            <div
                onMouseDown={hear}
                onMouseUp={hear}
                onPointerDown={hear}
                onPointerUp={hear}
                onTouchCancel={hear}
                onTouchEnd={hear}
                onTouchMove={hear}
                onTouchStart={hear}
            >
                <ModalFrame title="Graph" open onClose={() => {}}>
                    {children}
                </ModalFrame>
            </div>
        </CssVarsProvider>
    );
};

afterEach(() => {
    cleanup();
    heard.length = 0;
    for (const type of [...RELEASES, ...PRESSES]) {
        document.removeEventListener(type, listen);
        window.removeEventListener(type, listen);
    }
});

describe("ModalFrame: what leaves a dialog", () => {
    it.each(RELEASES)("lets %s reach document and window, not the React ancestors", (type) => {
        const behind = vi.fn();
        inDialog(<button type="button">inside</button>, behind);
        document.addEventListener(type, listen);
        window.addEventListener(type, listen);

        fireEvent(screen.getByText("inside"), new Event(type, { bubbles: true }));

        expect(heard).toEqual([type, type]);
        expect(behind).not.toHaveBeenCalled();
    });

    it.each(PRESSES)("keeps %s inside the dialog", (type) => {
        const behind = vi.fn();
        inDialog(<button type="button">inside</button>, behind);
        document.addEventListener(type, listen);

        fireEvent(screen.getByText("inside"), new Event(type, { bubbles: true }));

        expect(heard).toEqual([]);
        expect(behind).not.toHaveBeenCalled();
    });

    it("closes a tapped explanation on a press elsewhere in the dialog", async () => {
        inDialog(
            <>
                <ViewHint hint="What this means">?</ViewHint>
                <button type="button">elsewhere</button>
            </>
        );
        fireEvent.click(screen.getByText("?"));
        expect(screen.getByRole("tooltip")).toBeTruthy();

        await act(async () => {
            fireEvent.pointerDown(screen.getByText("elsewhere"));
        });

        await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    });
});

describe("DependencyEdge: the word on a line", () => {
    const edge = (targetX: number) =>
        render(
            <CssVarsProvider>
                <svg>
                    <DependencyEdge
                        {...({
                            id: "d-1",
                            sourceX: 0,
                            sourceY: 0,
                            targetX,
                            targetY: 0,
                            sourcePosition: Position.Right,
                            targetPosition: Position.Left,
                        } as unknown as EdgeProps)}
                    />
                </svg>
            </CssVarsProvider>
        );

    it("shows on a long line", () => {
        edge(200);
        expect(screen.getByText("Blocks")).toBeTruthy();
    });

    it("leaves a short line's ends free to grab", () => {
        edge(60);
        expect(screen.queryByText("Blocks")).toBeNull();
    });
});
