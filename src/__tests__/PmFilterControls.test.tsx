import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NoteModalHostZIndexProvider } from "../components/modals/noteModalHostZIndex";
import { PmFilterControl } from "../features/chat/components/pmFilter/PmFilterControl";
import { PmFilterEmpty } from "../features/chat/components/pmFilter/PmFilterEmpty";
import type { PmFilterChoices } from "../features/chat/components/pmFilter/PmFilterPanel";
import { PmFilterStrip } from "../features/chat/components/pmFilter/PmFilterStrip";
import type { PmCardFilterHandle } from "../features/chat/hooks/usePmCardFilter";
import {
    DEFAULT_PM_FILTER_STATE,
    emptyCustomFilter,
    PmFilterState,
    presetFilter,
} from "../features/chat/utils/pmCardFilter";
import type { ProjectStatusDef } from "../types/tasks";

/** The project chat's filter controls, rendered for real: the menu, Customize, and the strip. */

vi.mock("../i18n", async () => {
    const { en } = await import("../i18n/locales/en");
    return { useTranslation: () => ({ t: en }) };
});

afterEach(cleanup);

const handle = (over: Partial<PmCardFilterHandle> = {}): PmCardFilterHandle => ({
    enabled: true,
    state: DEFAULT_PM_FILTER_STATE,
    setState: vi.fn(),
    narrowing: false,
    filtering: false,
    loading: false,
    failed: false,
    paused: false,
    resume: vi.fn(),
    retry: vi.fn(),
    shown: 0,
    total: 0,
    viewChat: {} as never,
    fullMessages: [],
    viewMessages: [],
    viewKey: "",
    ...over,
});

const customStatus = (statusId: number, name: string): ProjectStatusDef => ({
    statusId,
    name,
    category: "Open",
    builtinKey: null,
    color: "",
    sortOrder: statusId,
    isDefault: false,
    isArchived: false,
    canTurnOff: true,
    canDelete: true,
});

const CHOICES: PmFilterChoices = {
    statuses: [
        { ...customStatus(1, "Open"), isDefault: true },
        customStatus(7, "Ready"),
        { ...customStatus(8, "Old"), isArchived: true },
    ],
    tags: ["bugfix", "ui"],
    members: [
        { id: "u1", name: "Aiko" },
        { id: "u2", name: "Ben" },
    ],
    milestones: [{ id: 10, title: "Launch" }],
    sprints: [{ id: 3, name: "Sprint 17" }],
};

const renderControl = (h: PmCardFilterHandle, choices = CHOICES, ensureLoaded = vi.fn()) => {
    render(
        <CssVarsProvider>
            <PmFilterControl choices={choices} ensureLoaded={ensureLoaded} handle={h} />
        </CssVarsProvider>
    );
    return { ensureLoaded };
};

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Filter cards" }));
const openPanel = () => {
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Customize/ }));
    return screen.getByRole("dialog");
};

describe("the filter menu", () => {
    it("offers four presets and Customize, and nothing else", () => {
        renderControl(handle());
        openMenu();
        const names = screen.getAllByRole("menuitem").map((el) => el.textContent?.trim());
        expect(names).toEqual([
            "All tasks",
            "My tasks",
            "Open tasks",
            "My open tasks",
            "Customize…",
        ]);
    });

    it("choosing a preset sets it", () => {
        const h = handle();
        renderControl(h);
        openMenu();
        fireEvent.click(screen.getByRole("menuitem", { name: "My open tasks" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "mineOpen" });
    });

    it("says when the filter is a custom one", () => {
        const state: PmFilterState = {
            kind: "custom",
            filter: { ...presetFilter("mine"), priorities: ["High"] },
        };
        renderControl(handle({ state, narrowing: true }));
        openMenu();
        expect(screen.getByRole("menuitem", { name: /Customize… · Custom filter/ })).toBeTruthy();
    });

    it("opens no panel until Customize is chosen", () => {
        renderControl(handle());
        openMenu();
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});

describe("Customize", () => {
    it("opens with the current choice, and asks for the lists it offers to be loaded", () => {
        const h = handle({ state: { kind: "preset", preset: "mine" }, narrowing: true });
        const { ensureLoaded } = renderControl(h);
        const dialog = openPanel();
        expect(within(dialog).getByText("Customize the filter")).toBeTruthy();
        expect(within(dialog).getByLabelText("Only tasks I'm involved in")).toHaveProperty(
            "checked",
            true
        );
        expect(ensureLoaded).toHaveBeenCalled();
    });

    it("lists the table's dimensions, and the project's own statuses (not the built-in or archived ones)", () => {
        renderControl(handle());
        const dialog = openPanel();
        for (const title of [
            "Show",
            "Status",
            "Priority",
            "Tags",
            "Assignee",
            "Milestone",
            "Sprint",
        ]) {
            expect(within(dialog).getByText(title), title).toBeTruthy();
        }
        expect(within(dialog).getByRole("button", { name: "Ready" })).toBeTruthy();
        expect(within(dialog).queryByRole("button", { name: "Old" })).toBeNull();
        // The built-in "Open" row is the category chip, once.
        expect(within(dialog).getAllByRole("button", { name: "Open" })).toHaveLength(1);
    });

    it("leaves out the groups the host has nothing for", () => {
        renderControl(handle(), { ...CHOICES, tags: [], milestones: null, sprints: null });
        const dialog = openPanel();
        expect(within(dialog).queryByText("Tags")).toBeNull();
        expect(within(dialog).queryByText("Milestone")).toBeNull();
        expect(within(dialog).queryByText("Sprint")).toBeNull();
        expect(within(dialog).getByText("Status")).toBeTruthy();
    });

    it("chips toggle, and Apply sets what was chosen", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        const high = within(dialog).getByRole("button", { name: "High" });
        expect(high.getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(high);
        expect(high.getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(within(dialog).getByRole("button", { name: "Ready" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "ui" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));

        expect(h.setState).toHaveBeenCalledWith({
            kind: "custom",
            filter: {
                ...emptyCustomFilter(),
                priorities: ["High"],
                statusIds: [7],
                tags: ["ui"],
            },
        });
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("applying a choice that equals a preset sets that preset, so the menu names it", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        fireEvent.click(within(dialog).getByLabelText("Only tasks I'm involved in"));
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "mine" });
    });

    it("Open, WIP, Blocked and Pending together are the Open tasks preset", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        for (const name of ["Open", "WIP", "Blocked", "Pending"]) {
            fireEvent.click(within(dialog).getByRole("button", { name }));
        }
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "open" });
    });

    it("picks roles when it is about me, and will not apply with none", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        expect(within(dialog).queryByText("I am involved when I am the")).toBeNull();
        fireEvent.click(within(dialog).getByLabelText("Only tasks I'm involved in"));
        expect(within(dialog).getByText("I am involved when I am the")).toBeTruthy();
        for (const role of ["Assignee", "Reporter", "Collaborator", "Commenter", "Mentioned"]) {
            fireEvent.click(within(dialog).getByLabelText(role));
        }
        expect(within(dialog).getByText("Pick at least one.")).toBeTruthy();
        const apply = within(dialog).getByRole("button", { name: "Apply" });
        expect(apply.hasAttribute("disabled")).toBe(true);
        fireEvent.click(within(dialog).getByLabelText("Assignee"));
        expect(apply.hasAttribute("disabled")).toBe(false);
        fireEvent.click(apply);
        expect(h.setState).toHaveBeenCalledWith({
            kind: "custom",
            filter: { ...emptyCustomFilter(), involvement: "me", roles: ["assignee"] },
        });
    });

    it("Cancel changes nothing, and Reset empties the draft", () => {
        const h = handle({ state: { kind: "preset", preset: "open" }, narrowing: true });
        renderControl(h);
        let dialog = openPanel();
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(h.setState).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();

        dialog = openPanel();
        expect(
            within(dialog).getByRole("button", { name: "WIP" }).getAttribute("aria-pressed")
        ).toBe("true");
        fireEvent.click(within(dialog).getByRole("button", { name: "Reset" }));
        expect(
            within(dialog).getByRole("button", { name: "WIP" }).getAttribute("aria-pressed")
        ).toBe("false");
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "all" });
    });

    it("opens at the dialog layer, and above the dialog that hosts the chat when there is one", () => {
        const layer = () =>
            Number(
                getComputedStyle(
                    screen.getByRole("dialog").closest(".MuiModal-root") as HTMLElement
                ).zIndex
            );
        renderControl(handle());
        openPanel();
        expect(layer()).toBe(10010);
        cleanup();

        render(
            <NoteModalHostZIndexProvider value={10020}>
                <CssVarsProvider>
                    <PmFilterControl choices={CHOICES} handle={handle()} />
                </CssVarsProvider>
            </NoteModalHostZIndexProvider>
        );
        openPanel();
        expect(layer()).toBe(10022);
    });

    it("each opening starts from the current choice, not from an earlier draft", () => {
        renderControl(handle());
        let dialog = openPanel();
        fireEvent.click(within(dialog).getByRole("button", { name: "High" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        dialog = openPanel();
        expect(
            within(dialog).getByRole("button", { name: "High" }).getAttribute("aria-pressed")
        ).toBe("false");
    });
});

describe("the strip", () => {
    const strip = (h: PmCardFilterHandle) =>
        render(
            <CssVarsProvider>
                <PmFilterStrip handle={h} />
            </CssVarsProvider>
        );

    it("shows nothing while no filter is in force", () => {
        strip(handle());
        expect(screen.queryByTestId("pm-filter-strip")).toBeNull();
    });

    it("says how much is shown, and offers the way out", () => {
        const h = handle({ narrowing: true, filtering: true, shown: 12, total: 57 });
        strip(h);
        expect(screen.getByText("Showing 12 of 57 cards")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Show all" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "all" });
    });

    it("says it is applying the filter while the first facts are on their way", () => {
        strip(handle({ narrowing: true, loading: true }));
        expect(screen.getByText("Applying the filter…")).toBeTruthy();
    });

    it("says when it could not load, and offers to try again", () => {
        const h = handle({ narrowing: true, failed: true });
        strip(h);
        expect(
            screen.getByText("The filter could not be loaded, so every card is shown.")
        ).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(h.retry).toHaveBeenCalled();
    });

    it("says when it stood aside for a card the person opened, and turns back on", () => {
        const h = handle({ paused: true });
        strip(h);
        expect(
            screen.getByText("The filter is paused so you can see the card you opened.")
        ).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Turn the filter back on" }));
        expect(h.resume).toHaveBeenCalled();
    });
});

describe("the empty state", () => {
    it("says nothing matches, and shows every card on request", () => {
        const h = handle({ narrowing: true, filtering: true });
        render(
            <CssVarsProvider>
                <PmFilterEmpty handle={h} />
            </CssVarsProvider>
        );
        expect(screen.getByText("No cards match this filter")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Show all cards" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "all" });
    });
});
