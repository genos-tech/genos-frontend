// MIP-3012: in a narrow sidebar an HTML note's Recents row gives its title the whole first line.
// The chip moves to the second line and the time to the title's tooltip; other rows do not change.
// jsdom has no container queries, so the rules are read from the generated CSS; the widths
// themselves were checked in a browser.
import { List } from "@mui/joy";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RecentNoteItem } from "../features/notes/common/components/RecentNoteItem";
import { NoteUnreadProvider } from "../features/notes/common/context/NoteUnreadContext";
import type { NoteManagementState } from "../hooks/notes/useNoteManagement";

afterEach(cleanup);

const useNM = {
    currentNoteType: 1,
    tabsApi: { activeTab: null },
    setCurrentNoteType: vi.fn(),
    loadNote: vi.fn(),
    isNoteFavorited: () => false,
    toggleFavorite: vi.fn(),
} as unknown as NoteManagementState;

const renderRow = ({ html = true, location = "My Notes" as string | null } = {}) =>
    render(
        <NoteUnreadProvider value={{ isUnread: () => false, markRead: vi.fn(), unreadNotes: [] }}>
            <CssVarsProvider>
                <List>
                    <RecentNoteItem
                        locate={() => location}
                        noteType={1}
                        openedAt="2026-11-01T09:30:00Z"
                        useNM={useNM}
                        note={{
                            noteType: 1,
                            noteId: 5,
                            parentNoteId: null,
                            title: "Weekly support metrics",
                            tsUpdated: "",
                            ...(html && { bodyFormat: "html" as const }),
                        }}
                    />
                </List>
            </CssVarsProvider>
        </NoteUnreadProvider>
    );

/** What the element's own classes declare inside the narrow-row container query. */
const narrowCss = (el: Element) => {
    const css = [...document.querySelectorAll("style")].map((s) => s.textContent).join("");
    return [...el.classList]
        .flatMap((name) => [
            ...css.matchAll(
                new RegExp(
                    `@container \\(max-width: 279px\\)\\{\\.${name}([^{]*)\\{([^}]*)\\}`,
                    "g"
                )
            ),
        ])
        .map((m) => `${m[1].trim()} ${m[2]}`.trim())
        .join(";");
};

const slot = (name: string) => document.querySelector(`[data-chip-slot="${name}"]`)!;
const time = () => screen.getByText(/\d{1,2}:\d{2}/);

describe("an HTML note's Recents row when the sidebar is narrow", () => {
    it("moves the chip to the second line and drops the time and the empty slot", () => {
        renderRow();
        expect(narrowCss(slot("second-line"))).toContain("display:inline-flex");
        expect(slot("second-line").querySelector("[data-html-note-chip]")).not.toBeNull();
        expect(narrowCss(slot("title-line"))).toContain("display:none");
        expect(narrowCss(time())).toContain("display:none");
        expect(narrowCss(document.querySelector("li")!)).toContain(
            ".NavItem-trailing display:none"
        );
    });

    it("keeps the chip on the title line when the row has no second line", () => {
        renderRow({ location: null });
        expect(document.querySelector('[data-chip-slot="second-line"]')).toBeNull();
        expect(narrowCss(slot("title-line"))).not.toContain("display:none");
        expect(narrowCss(time())).toContain("display:none");
    });

    it("leaves any other note's row as it was", () => {
        renderRow({ html: false });
        expect(document.querySelector("[data-chip-slot]")).toBeNull();
        expect(narrowCss(time())).toBe("");
        expect(narrowCss(document.querySelector("li")!)).toBe("");
    });

    it("gives the whole title as the app tooltip once it is cut off", async () => {
        renderRow();
        const title = screen.getByText("Weekly support metrics");
        Object.defineProperty(title, "scrollWidth", { value: 300 });
        Object.defineProperty(title, "clientWidth", { value: 80 });
        fireEvent.pointerEnter(title);
        fireEvent.mouseOver(title);
        expect(await screen.findByRole("tooltip")).toHaveTextContent("Weekly support metrics");
        expect(title).not.toHaveAttribute("title");
    });
});
