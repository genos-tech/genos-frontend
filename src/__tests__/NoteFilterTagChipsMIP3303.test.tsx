/**
 * MIP-3303: the notes filter's chosen tags show as removable chips under "Results (N)", and the
 * empty state of a tag-only filter has a Clear button.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NoteFilterResults } from "../features/notes/common/components/NoteFilterResults";
import { en } from "../i18n/locales/en";
import type { NoteTagWithUsage } from "../types/notes";

const tag = (tagId: number, name: string) =>
    ({
        tagId,
        name,
        color: "#ffa823",
        textColor: "#000000",
        isDefault: false,
        noteCount: 0,
    }) as NoteTagWithUsage;

const show = (props: { query?: string; tags: NoteTagWithUsage[] }) => {
    const onRemoveTag = vi.fn();
    const onClearTags = vi.fn();
    render(
        <CssVarsProvider>
            <NoteFilterResults
                activeTab={undefined}
                listRef={() => {}}
                locate={() => null}
                query={props.query ?? ""}
                result={{ hits: [], total: 0 }}
                tags={props.tags}
                useNM={{} as never}
                onClearTags={onClearTags}
                onKeyDown={() => {}}
                onOpened={() => {}}
                onRemoveTag={onRemoveTag}
            />
        </CssVarsProvider>
    );
    return { onRemoveTag, onClearTags };
};

describe("the filter's tag chips", () => {
    it("shows each chosen tag, and its × takes that tag off the filter", () => {
        const { onRemoveTag } = show({ tags: [tag(1, "Roadmap"), tag(2, "Design")] });
        expect(screen.getByText("Roadmap")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Remove Design from the filter" }));
        expect(onRemoveTag).toHaveBeenCalledWith(2);
    });

    it("an empty tag-only result has a Clear button", () => {
        const { onClearTags } = show({ tags: [tag(1, "Roadmap")] });
        expect(screen.getByText(en.notes.tags.noMatch)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: en.notes.tags.filterClear }));
        expect(onClearTags).toHaveBeenCalled();
    });

    it("no tags: no chip row and no Clear", () => {
        show({ query: "zzz", tags: [] });
        expect(document.querySelector("[data-note-filter-tags]")).toBeNull();
        expect(screen.queryByRole("button", { name: en.notes.tags.filterClear })).toBeNull();
    });
});
