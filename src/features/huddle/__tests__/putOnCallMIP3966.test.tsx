import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { loadSpecificNote } from "../../notes/common/services/loadSpecificNote";
import { loadSpecificTask } from "../../tasks/services/loadSpecificTask";
import { recordTaskLoadFailure } from "../../tasks/services/taskLoadFailure";
import type { HuddleApp } from "../huddleApp";
import type { SharedItem } from "../together/togetherApi";
import { TogetherTab } from "../together/TogetherTab";
import type { Shared } from "../together/useShared";

vi.mock("../liveHuddles", () => ({ huddleSession: () => ({ userId: "me", accessToken: "t" }) }));
vi.mock("../../tasks/services/loadSpecificTask", () => ({ loadSpecificTask: vi.fn() }));
vi.mock("../../notes/common/services/loadSpecificNote", () => ({ loadSpecificNote: vi.fn() }));

const task: SharedItem = { kind: "task", id: 41, projectId: 3, sharedBy: "ann" };
const note: SharedItem = { kind: "note", id: 7, noteType: 2, sharedBy: "me" };
const open = vi.fn();
const app = { myself: { teamId: "t" }, open, notes: [], refreshNotes: vi.fn() };

const show = (items: SharedItem[] = [task], patch: Partial<Shared> = {}) =>
    render(
        <CssVarsProvider>
            <AvatarContextProvider
                value={{ teamMemberProfiles: { ann: { userName: "Ann" } } } as never}
            >
                <TogetherTab
                    app={app as unknown as HuddleApp}
                    shared={{ items, put: vi.fn(), takeOff: vi.fn(), ...patch }}
                />
            </AvatarContextProvider>
        </CssVarsProvider>
    );
const settle = () => act(async () => {});

beforeEach(() => {
    open.mockClear();
    vi.mocked(loadSpecificTask).mockResolvedValue([{ title: "Release checklist" } as never]);
});
afterEach(cleanup);

describe("a task or note on the call", () => {
    it("shows its title, who put it there, and opens it", async () => {
        show();
        await settle();
        expect(screen.getByText("Release checklist")).toBeTruthy();
        expect(screen.getByText("Task · put on the call by Ann")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Open Release checklist" }));
        expect(open).toHaveBeenCalledWith("/workspace/tasks/project/3/task/41");
        // Read from the server, so that access that is gone says so.
        expect(loadSpecificTask).toHaveBeenCalledWith(app.myself, 3, 41, "t", {
            forceRefresh: true,
        });
    });

    it("speaks to the person who put it there", async () => {
        vi.mocked(loadSpecificNote).mockResolvedValue({ title: "Plan" });
        show([note]);
        await settle();
        expect(screen.getByText("Note · you put it on the call")).toBeTruthy();
    });

    it("says so, with no title, to somebody who cannot open the task", async () => {
        vi.mocked(loadSpecificTask).mockImplementation(async (_me, _project, id) => {
            recordTaskLoadFailure(id, "refused");
            return [];
        });
        show();
        await settle();
        expect(screen.getByText("You can't open this task.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /^Open/ })).toBeNull();
    });

    it("says so to somebody who cannot open the note", async () => {
        vi.mocked(loadSpecificNote).mockResolvedValue({ error: "forbidden" });
        show([note]);
        await settle();
        expect(screen.getByText("You can't open this note.")).toBeTruthy();
        // The card says it, so no other message does.
        expect(loadSpecificNote).toHaveBeenCalledWith(app.myself, 2, 7, "t", { quiet: true });
    });

    it("opens a task's note on its page", async () => {
        vi.mocked(loadSpecificNote).mockResolvedValue({
            title: "Plan",
            projectId: 3,
            taskId: 41,
        });
        show([note]);
        await settle();
        fireEvent.click(screen.getByRole("button", { name: "Open Plan" }));
        expect(open).toHaveBeenCalledWith("/workspace/notes/task/project/3/task/41/note/7");
    });

    it("offers another try when the server did not answer", async () => {
        vi.mocked(loadSpecificNote).mockResolvedValueOnce(undefined);
        vi.mocked(loadSpecificNote).mockResolvedValueOnce({ title: "Plan", projectId: 3 });
        show([note]);
        await settle();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await settle();
        expect(screen.getByText("Plan")).toBeTruthy();
    });

    it("is taken off the call", async () => {
        const takeOff = vi.fn().mockResolvedValue(true);
        show([task], { takeOff });
        fireEvent.click(screen.getByRole("button", { name: "Take off the call" }));
        await settle();
        expect(takeOff).toHaveBeenCalledWith(task);
    });

    it("says what to do when nothing is on the call", () => {
        show([]);
        expect(screen.getByText(/Nothing on the call yet/)).toBeTruthy();
    });
});
