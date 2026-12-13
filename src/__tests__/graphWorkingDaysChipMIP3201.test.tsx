/**
 * MIP-3201: the task graph header's working-days chip asks the App root for the project profile,
 * which opens above the graph at the Working days row.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProjectProfileHost } from "../features/admin/components/modals/ProjectProfileHost";
import { WorkingDaysField } from "../features/admin/components/WorkingDaysField";
import { publishOpenableProjects } from "../features/admin/services/projectProfileLink";
import { WorkingDaysChip } from "../features/tasks/diagram/components/WorkingDaysChip";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../features/admin/components/modals/ProjectProfileDialogs", () => ({
    ProjectProfileDialogs: (props: {
        pmChat: { chatId: string };
        focusSection?: string;
        zIndex?: number;
        setOpen: (open: boolean) => void;
    }) => (
        <button
            data-focus={props.focusSection}
            data-testid="project-profile"
            data-z={props.zIndex}
            type="button"
            onClick={() => props.setOpen(false)}
        >
            {props.pmChat.chatId}
        </button>
    ),
}));

const chats = [
    { chatId: "gm", chatType: 2, project: { projectId: 7 } },
    { chatId: "pm-7", chatType: 3, project: { projectId: 7 } },
];
const host = (allChats: unknown[]) => (
    <ProjectProfileHost
        myself={{} as never}
        setMyself={vi.fn()}
        socket={null}
        useCM={{ allChats } as never}
        useTEM={{} as never}
        useUISM={{} as never}
    />
);
const chip = () =>
    screen.queryByRole("button", { name: en.tasks.diagram.tooltips.changeWorkingDays });
const profile = () => screen.queryByTestId("project-profile");

const show = (workingDays?: number[], hostZIndex = 9999, allChats: unknown[] = chats) => (
    <CssVarsProvider>
        <WorkingDaysChip hostZIndex={hostZIndex} projectId={7} workingDays={workingDays} />
        {host(allChats)}
    </CssVarsProvider>
);

afterEach(() => {
    cleanup();
    publishOpenableProjects([]);
});

describe("task graph working-days chip", () => {
    it("opens this project's profile at the Working days row, and closes it again", async () => {
        render(show());
        fireEvent.click(chip()!);
        // Its code is fetched on the first opening.
        expect((await screen.findByTestId("project-profile")).textContent).toBe("pm-7");
        expect(profile()!.dataset.focus).toBe("workingDays");
        fireEvent.click(profile()!);
        expect(profile()).toBeNull();
    });

    it.each([
        [9999, "10001"],
        [10035, "10037"],
    ])("opens the profile above a graph on layer %s", async (graphLayer, layer) => {
        render(show(undefined, graphLayer));
        fireEvent.click(chip()!);
        expect((await screen.findByTestId("project-profile")).dataset.z).toBe(layer);
    });

    it("is not offered when the project has no chat to open the profile from", () => {
        render(show(undefined, 9999, []));
        expect(chip()).toBeNull();
    });

    it("forgets the request when the project leaves, instead of reopening later", async () => {
        const view = render(show());
        fireEvent.click(chip()!);
        await screen.findByTestId("project-profile");
        act(() => view.rerender(show(undefined, 9999, [])));
        expect(profile()).toBeNull();
        view.rerender(show());
        expect(profile()).toBeNull();
    });

    it.each([[undefined], [[1, 2, 3, 4, 5]]])(
        "draws no week for Monday to Friday (%s)",
        (days) => {
            render(show(days));
            expect(screen.queryByTestId("working-days-marker")).toBeNull();
        }
    );

    it("draws the week, Monday first, when the days are others", () => {
        render(show([1, 2, 3, 4, 5, 6]));
        expect(screen.getByTestId("working-days-chip").getAttribute("aria-label")).toContain(
            "Sat"
        );
        const bars = [...screen.getByTestId("working-days-marker").children] as HTMLElement[];
        expect(bars.map((b) => b.dataset.on)).toEqual([
            "true",
            "true",
            "true",
            "true",
            "true",
            "true",
            "false",
        ]);
    });
});

describe("the Working days row asked for", () => {
    const field = (spotlight?: boolean) => (
        <CssVarsProvider>
            <WorkingDaysField
                canEdit={false}
                spotlight={spotlight}
                value={undefined}
                onSave={vi.fn()}
            />
        </CssVarsProvider>
    );

    it("takes the focus and is scrolled to, also for someone who cannot edit", () => {
        const scrolled = vi.fn();
        window.HTMLElement.prototype.scrollIntoView = scrolled;
        render(field(true));
        expect(document.activeElement?.getAttribute("aria-label")).toBe("Monday");
        expect(scrolled).toHaveBeenCalledWith({ block: "center" });
    });

    it("leaves the focus alone when the profile was opened the usual way", () => {
        render(field());
        expect(document.activeElement).toBe(document.body);
    });
});
