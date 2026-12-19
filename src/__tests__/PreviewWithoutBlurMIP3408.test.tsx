/**
 * MIP-3408: an open preview must not blur the page behind it. Chrome computes a `backdrop-filter`
 * again on every frame anything behind it moves, and an "online" dot pulses all the time, so a note
 * just lying open in the preview kept the GPU fully busy and dropped a third of the frames.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cssOf } from "./utils/cssOf";

import { UrlLinkModal } from "../components/modals/UrlLinkModal";
import type { ModalTarget } from "../utils/parseInternalUrl";

let isMobileViewport = false;
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => isMobileViewport }));
vi.mock("../components/modals/views/ModalNoteView", () => ({ ModalNoteView: () => null }));
vi.mock("../components/modals/views/ModalTaskView", () => ({ ModalTaskView: () => null }));

const NOTE: ModalTarget = { kind: "myNote", noteId: 1 };
const TASK: ModalTarget = { kind: "task", projectId: 1, taskId: 2 };

const baseProps = {
    onClose: vi.fn(),
    accessToken: "token",
    myself: { teamId: "team-1", userId: "u1" },
    setMyself: vi.fn(),
    socket: null,
    useTEM: {},
    useUISM: {},
    useCM: {},
    useTM: {},
    usePM: {},
    useNM: {},
    useSM: {},
    useTG: {},
} as unknown as React.ComponentProps<typeof UrlLinkModal>;

describe("the preview's backdrop", () => {
    beforeEach(() => {
        isMobileViewport = false;
        document.body.innerHTML = "";
    });

    it.each([
        ["a note on a computer", NOTE, false],
        ["a task on a computer", TASK, false],
        ["a note on a phone", NOTE, true],
    ])("dims without a blur: %s", (_name, target, phone) => {
        isMobileViewport = phone;
        render(
            <CssVarsProvider>
                <UrlLinkModal {...baseProps} target={target} />
            </CssVarsProvider>
        );
        const css = cssOf(document.querySelector(".MuiModal-backdrop")!);
        // The last declaration is the one that counts: Joy's own default (a blur) may come first.
        expect(css.match(/backdrop-filter:[^;}]*/g)?.at(-1)).toMatch(/backdrop-filter:\s*none/);
        expect(css).toMatch(/background-color:\s*var\(--g-scrim\)/);
    });
});
