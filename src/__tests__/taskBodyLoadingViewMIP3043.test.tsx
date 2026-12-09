/**
 * MIP-3043: while a task's (or milestone's) body is still on its way, the empty read-only editor
 * wore no sign that it was loading. `BnTaskPreview` now lays a "Loading…" view over it, only
 * for that wait: never on the create form, never over a saved copy shown offline, and gone the
 * moment the text has loaded.
 *
 * The real `BnTaskPreview` runs; the collaborative hook is the test's lever (`bodyLoading`),
 * the BlockNote view is a stub.
 */
import type { ReactNode } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BnTaskPreview } from "../components/editors/bnTaskPreview";
import type { UserProps } from "../types/admin";

const world = vi.hoisted(() => ({
    collab: { bodyLoaded: false, bodyLoading: true } as {
        bodyLoaded: boolean;
        bodyLoading: boolean;
    },
    editor: null as unknown,
}));

vi.mock("../components/editors/genos/useGenosEditor", () => ({
    useGenosCollabEditor: () => {
        world.editor ??= BlockNoteEditor.create();
        return { editor: world.editor, threadStore: null, collabScope: null, ...world.collab };
    },
}));
vi.mock("@blocknote/mantine", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@blocknote/mantine")>()),
    // No children: the toolbars and menus inside need a real editor context, and the Loading view
    // is a sibling of the view, not one of them.
    BlockNoteView: (props: { children?: ReactNode; editable?: boolean }) => (
        <div data-editable={String(props.editable)} data-testid="bn-view" />
    ),
}));
vi.mock("@blocknote/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@blocknote/react")>()),
    SideMenuController: () => null,
    FormattingToolbarController: () => null,
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "token" }),
}));

const myself = { teamId: "team-1", userId: "user-1", userName: "me" } as UserProps;

const mount = (extra: { isNewTask?: boolean } = {}) =>
    render(
        <CssVarsProvider>
            <BnTaskPreview
                body={[]}
                myself={myself}
                setBody={vi.fn()}
                setMyself={vi.fn()}
                setTaskBodyEdited={vi.fn()}
                setTaskBodySaved={vi.fn()}
                socket={null}
                taskId={42}
                useCM={{} as never}
                useTEM={{ teamMembers: [], teamMemberProfiles: {} } as never}
                useUISM={{} as never}
                {...extra}
            />
        </CssVarsProvider>
    );

afterEach(() => {
    cleanup();
    world.collab = { bodyLoaded: false, bodyLoading: true };
});

describe("the Loading view on the task / milestone body (MIP-3043)", () => {
    it("shows while the text is on its way, over a read-only editor", () => {
        mount();
        expect(screen.getByTestId("task-body-loading")).toBeTruthy();
        expect(screen.getByRole("status").textContent).toContain("Loading");
        expect(screen.getByTestId("bn-view").getAttribute("data-editable")).toBe("false");
    });

    it("is gone once the text has loaded, and the editor is editable", () => {
        world.collab = { bodyLoaded: true, bodyLoading: false };
        mount();
        expect(screen.queryByTestId("task-body-loading")).toBeNull();
        expect(screen.getByTestId("bn-view").getAttribute("data-editable")).toBe("true");
    });

    it("is not drawn over a saved copy shown offline: not loaded, not loading", () => {
        world.collab = { bodyLoaded: false, bodyLoading: false };
        mount();
        expect(screen.queryByTestId("task-body-loading")).toBeNull();
    });

    it("is never drawn on the create form: there is nothing to wait for", () => {
        mount({ isNewTask: true });
        expect(screen.queryByTestId("task-body-loading")).toBeNull();
    });
});
