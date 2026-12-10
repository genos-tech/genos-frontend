import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NoteModalHostZIndexProvider } from "../components/modals/noteModalHostZIndex";
import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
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
import type { UserProps } from "../types/admin";
import type { ProjectStatusDef } from "../types/tasks";

/** The project chat's filter controls, rendered for real: the menu, Customize, and the strip. */

vi.mock("../i18n", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../i18n")>();
    const { en } = await import("../i18n/locales/en");
    return { ...actual, useTranslation: () => ({ t: en }) };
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
    tags: [
        { name: "bugfix", color: "#8e23ff" },
        { name: "ui", color: "#00ffff" },
    ],
    members: [
        { id: "u1", name: "Aiko" },
        { id: "u2", name: "Ben" },
    ],
    milestones: [{ id: 10, title: "Launch" }],
    sprints: [{ id: 3, name: "Sprint 17", startDate: "2026-12-01", endDate: "2026-12-14" }],
};

const renderControl = (h: PmCardFilterHandle, choices = CHOICES, ensureLoaded = vi.fn()) => {
    render(
        <AvatarContextProvider
            value={{
                myself: { userId: "me", userName: "Me" } as unknown as UserProps,
                setMyself: () => {},
                teamMemberProfiles: {},
                setTeamMemberProfiles: () => {},
                socket: null,
                useCM: {} as never,
                useUISM: {} as never,
            }}
        >
            <CssVarsProvider>
                <PmFilterControl choices={choices} ensureLoaded={ensureLoaded} handle={h} />
            </CssVarsProvider>
        </AvatarContextProvider>
    );
    return { ensureLoaded };
};

/** A choice chip: the button that can be pressed (Joy's own dropdown arrow in the people field
 *  is also a button called "Open"). */
const chipsNamed = (root: HTMLElement, name: string) =>
    within(root)
        .getAllByRole("button", { name })
        .filter((b) => b.hasAttribute("aria-pressed"));
const chip = (root: HTMLElement, name: string) => {
    const found = chipsNamed(root, name);
    expect(found, `a chip named ${name}`).toHaveLength(1);
    return found[0];
};
const pressed = (root: HTMLElement, name: string) => chip(root, name).getAttribute("aria-pressed");
const involvedOnly = (root: HTMLElement) =>
    within(root).getByRole("radio", { name: "Only tasks I'm involved in" });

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

describe("the filter button", () => {
    it("has a tooltip that names it", async () => {
        renderControl(handle());
        const button = screen.getByRole("button", { name: "Filter cards" });
        fireEvent.mouseOver(button);
        fireEvent.focus(button);
        const tip = await screen.findByRole("tooltip");
        expect(tip.textContent).toBe("Filter cards");
    });

    it("keeps its tooltip while a filter is on", async () => {
        renderControl(handle({ state: { kind: "preset", preset: "mine" }, narrowing: true }));
        const button = screen.getByRole("button", { name: "Filter cards" });
        fireEvent.mouseOver(button);
        fireEvent.focus(button);
        expect((await screen.findByRole("tooltip")).textContent).toBe("Filter cards");
    });
});

describe("Customize", () => {
    it("opens with the current choice, and asks for the lists it offers to be loaded", () => {
        const h = handle({ state: { kind: "preset", preset: "mine" }, narrowing: true });
        const { ensureLoaded } = renderControl(h);
        const dialog = openPanel();
        expect(within(dialog).getByText("Customize the filter")).toBeTruthy();
        expect(involvedOnly(dialog).getAttribute("aria-checked")).toBe("true");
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
        expect(chip(dialog, "Ready")).toBeTruthy();
        expect(within(dialog).queryByRole("button", { name: "Old" })).toBeNull();
        // The built-in "Open" row is the category chip, once.
        expect(chipsNamed(dialog, "Open")).toHaveLength(1);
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
        const high = chip(dialog, "High");
        expect(high.getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(high);
        expect(high.getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(chip(dialog, "Ready"));
        fireEvent.click(chip(dialog, "ui"));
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
        fireEvent.click(involvedOnly(dialog));
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "mine" });
    });

    it("Open, WIP, Blocked and Pending together are the Open tasks preset", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        for (const name of ["Open", "WIP", "Blocked", "Pending"]) {
            fireEvent.click(chip(dialog, name));
        }
        fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({ kind: "preset", preset: "open" });
    });

    it("picks roles when it is about me, and will not apply with none", () => {
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        expect(within(dialog).queryByText("I am involved when I am the")).toBeNull();
        fireEvent.click(involvedOnly(dialog));
        expect(within(dialog).getByText("I am involved when I am the")).toBeTruthy();
        for (const role of ["Assignee", "Reporter", "Collaborator", "Commenter", "Mentioned"]) {
            fireEvent.click(chip(dialog, role));
        }
        expect(within(dialog).getByText("Pick at least one.")).toBeTruthy();
        const apply = within(dialog).getByRole("button", { name: "Apply" });
        expect(apply.hasAttribute("disabled")).toBe(true);
        fireEvent.click(chip(dialog, "Assignee"));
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
        expect(pressed(dialog, "WIP")).toBe("true");
        fireEvent.click(within(dialog).getByRole("button", { name: "Reset" }));
        expect(pressed(dialog, "WIP")).toBe("false");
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

    it("draws a status, a priority and a tag as the rest of the app does", () => {
        renderControl(handle());
        const dialog = openPanel();
        // The chip's button is an overlay; what it holds is drawn beside it, in the chip.
        const holder = (name: string) => chip(dialog, name).parentElement as HTMLElement;
        // A status: the shared icon-and-name label, the icon in the status's color.
        expect(holder("Open").querySelector("svg")).toBeTruthy();
        // A priority: its bars (three filled for Normal), as in the table.
        expect(holder("Normal").querySelector('[data-testid="PriorityBars3"]')).toBeTruthy();
        // A tag: the shared tag chip, titled with its name, with the color a person gave it.
        const tag = holder("ui").querySelector('span[title="ui"]');
        expect(tag).toBeTruthy();
        expect(tag?.innerHTML ?? "").toMatch(/#00ffff|rgb\(0, 255, 255\)/i);
    });

    it("picks a person from the shared member field, and 'Unassigned', and applies them", async () => {
        const user = userEvent.setup();
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        await user.click(within(dialog).getByRole("combobox", { name: "Assignee" }));
        await user.click(await screen.findByRole("option", { name: /Unassigned/ }));
        // The list closes after each pick: reopen it for the next person.
        await user.click(within(dialog).getByRole("combobox", { name: "Assignee" }));
        await user.click(await screen.findByRole("option", { name: /Aiko/ }));
        await user.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({
            kind: "custom",
            filter: { ...emptyCustomFilter(), memberKeys: ["__none__", "u1"] },
        });
    });

    it("picks a milestone and a sprint from the same select the Task Stats page uses", async () => {
        const user = userEvent.setup();
        const h = handle();
        renderControl(h);
        const dialog = openPanel();
        await user.click(within(dialog).getByRole("combobox", { name: "Milestone" }));
        await user.click(await screen.findByRole("option", { name: "Launch" }));
        await user.keyboard("{Escape}");
        await user.click(within(dialog).getByRole("combobox", { name: "Sprint" }));
        await user.click(
            await screen.findByRole("option", { name: /Sprint 17 · 2026-12-01 → 2026-12-14/ })
        );
        await user.keyboard("{Escape}");
        await user.click(within(dialog).getByRole("button", { name: "Apply" }));
        expect(h.setState).toHaveBeenCalledWith({
            kind: "custom",
            filter: { ...emptyCustomFilter(), milestoneKeys: [10], sprintKeys: [3] },
        });
    });

    it("each opening starts from the current choice, not from an earlier draft", () => {
        renderControl(handle());
        let dialog = openPanel();
        fireEvent.click(chip(dialog, "High"));
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        dialog = openPanel();
        expect(pressed(dialog, "High")).toBe("false");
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
