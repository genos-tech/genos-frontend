/**
 * MIP-1056: the task sidebar's folding rows logged "Invalid prop `data-first-child` supplied to
 * `React.Fragment`" in the dev build, because `Toggler` handed Joy's `ListItem` a Fragment.
 */
import { List, ListItem } from "@mui/joy";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Toggler } from "../features/tasks/components/sidebar/common";

afterEach(() => vi.restoreAllMocks());

const tree = (label: string) => (
    <List>
        <Toggler
            renderToggle={() => <div data-testid="row">{label}</div>}
            asListItem
            defaultExpanded
        >
            <List>
                <ListItem>inside</ListItem>
            </List>
        </Toggler>
    </List>
);

describe("Toggler as a list item", () => {
    it("logs no Fragment warning, on the first render and on the next", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const view = render(tree("one"));
        view.rerender(tree("two"));
        expect(error.mock.calls.filter((args) => args.join(" ").includes("Fragment"))).toEqual([]);
    });

    it("keeps the toggle row and the body directly in the <li>, as before", () => {
        const { getByTestId } = render(tree("one"));
        const row = getByTestId("row");
        const item = row.parentElement!;
        expect(item.tagName).toBe("LI");
        expect(item.children).toHaveLength(2);
        expect(item.children[0]).toBe(row);
        expect(item.children[1].textContent).toBe("inside");
        for (const child of item.children) expect(child).not.toHaveAttribute("data-first-child");
    });
});
