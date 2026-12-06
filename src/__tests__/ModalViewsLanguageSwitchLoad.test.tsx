/**
 * The modal note / task views load their target in an effect. Switching the interface
 * language while a load is running must NOT start a second load, and the failure message
 * shown when it ends must be in the language the person switched to.
 */
import "fake-indexeddb/auto";

import { ReactElement } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModalNoteView } from "../components/modals/views/ModalNoteView";
import { ModalTaskView } from "../components/modals/views/ModalTaskView";
import { loadSpecificNote } from "../features/notes/common/services/loadSpecificNote";
import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import { I18nContext } from "../i18n/i18nContext";
import { en } from "../i18n/locales/en";
import type { Messages } from "../i18n/types";

vi.mock("../features/notes/common/services/loadSpecificNote", () => ({
    loadSpecificNote: vi.fn(),
}));
vi.mock("../features/tasks/services/loadSpecificTask", () => ({
    loadSpecificTask: vi.fn(),
}));
vi.mock("../features/tasks/components/contents/TaskPreview", () => ({
    TaskPreview: () => <div />,
}));

const withMessages = (modalView: Record<string, string>): Messages => ({
    ...en,
    common: { ...en.common, modalView: { ...en.common.modalView, ...modalView } },
});
const wrap = (t: Messages, ui: ReactElement) => (
    <I18nContext.Provider value={{ t, locale: "en", setLocale: () => {} }}>
        <CssVarsProvider>{ui}</CssVarsProvider>
    </I18nContext.Provider>
);

const common = {
    onClose: vi.fn(),
    accessToken: "token",
    myself: { teamId: "team-1", userId: "u1" },
    setMyself: vi.fn(),
    socket: { emit: vi.fn() },
    useTEM: {},
    useUISM: {},
    useCM: {},
    useTM: {},
    usePM: {},
    useSM: {},
    useNM: { myNoteMeta: [], taskNoteMeta: [], chatNoteMeta: [], recordNoteOpen: vi.fn() },
    hostZIndex: 10020,
};

const first = withMessages({ noteUnavailable: "note gone", taskUnavailable: "task gone" });
const second = withMessages({
    noteUnavailable: "NOTE GONE (ja)",
    taskUnavailable: "TASK GONE (ja)",
});

describe("modal views: a language switch during a load", () => {
    beforeEach(() => {
        vi.mocked(loadSpecificNote).mockReset();
        vi.mocked(loadSpecificTask).mockReset();
    });

    it("note: loads once and shows the new language's message", async () => {
        let finish: (v: unknown) => void = () => {};
        vi.mocked(loadSpecificNote).mockReturnValue(
            new Promise((r) => {
                finish = r;
            }) as never
        );
        const el = (t: Messages) =>
            wrap(
                t,
                <ModalNoteView
                    {...(common as unknown as React.ComponentProps<typeof ModalNoteView>)}
                    target={{ kind: "myNote", noteId: 1 }}
                />
            );
        const { rerender } = render(el(first));
        rerender(el(second));
        expect(loadSpecificNote).toHaveBeenCalledTimes(1);
        await act(async () => finish(undefined));
        expect(await screen.findByText("NOTE GONE (ja)")).toBeInTheDocument();
    });

    it("task: loads once and shows the new language's message", async () => {
        let finish: (v: unknown) => void = () => {};
        vi.mocked(loadSpecificTask).mockReturnValue(
            new Promise((r) => {
                finish = r;
            }) as never
        );
        const el = (t: Messages) =>
            wrap(
                t,
                <ModalTaskView
                    {...(common as unknown as React.ComponentProps<typeof ModalTaskView>)}
                    target={{ kind: "task", projectId: 1, taskId: 2 } as never}
                />
            );
        const { rerender } = render(el(first));
        rerender(el(second));
        expect(loadSpecificTask).toHaveBeenCalledTimes(1);
        await act(async () => finish(undefined));
        expect(await screen.findByText("TASK GONE (ja)")).toBeInTheDocument();
    });
});
