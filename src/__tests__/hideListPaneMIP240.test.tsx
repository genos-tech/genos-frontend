import { fireEvent, render, screen } from "@testing-library/react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HideListButton } from "../components/layout/listPane/ListPaneButtons";
import { usePaneMaxSize } from "../components/layout/listPane/listPaneContext";
import { ListPaneFrame } from "../components/layout/listPane/ListPaneFrame";
import { useListPane } from "../components/layout/listPane/useListPane";
import { ResizeHandle } from "../components/ui/ResizeHandle";

// MIP-240: the list beside Chats, Tasks and Notes can be hidden. The real panel library runs here:
// its browser build, because the one vitest picks by default is for a server and lays nothing out.
vi.mock(
    "react-resizable-panels",
    () =>
        // prettier-ignore
        // @ts-expect-error The build file ships no types of its own.
        import("../../node_modules/react-resizable-panels/dist/react-resizable-panels.browser.development.js")
);

const Beside = () => (
    <Panel data-testid="page" id="2" maxSize={usePaneMaxSize(85)} minSize={30} order={2}>
        page
    </Panel>
);

const Layout = () => {
    const pane = useListPane("chat");
    return (
        <ListPaneFrame pane={pane}>
            <PanelGroup direction="horizontal">
                <Panel
                    defaultSize={22}
                    id="1"
                    maxSize={30}
                    minSize={10}
                    order={1}
                    {...pane.panelProps}
                >
                    <input aria-label="filter" defaultValue="" />
                    <HideListButton />
                </Panel>
                <ResizeHandle />
                <Beside />
            </PanelGroup>
        </ListPaneFrame>
    );
};

const panelSize = (id: string) =>
    Number(document.querySelector(`[data-panel-id="${id}"]`)?.getAttribute("data-panel-size"));

describe("hide the list (MIP-240)", () => {
    beforeEach(() => localStorage.clear());

    it("gives the page the whole width, keeps the list mounted, and brings back the same width", () => {
        render(<Layout />);
        fireEvent.change(screen.getByLabelText("filter"), { target: { value: "abc" } });
        expect(panelSize("1")).toBe(22);

        fireEvent.click(screen.getByTestId("hide-list-button"));
        expect(panelSize("1")).toBe(0);
        expect(panelSize("2")).toBe(100);
        expect(localStorage.getItem("genos.listPaneHidden.chat")).toBe("1");
        expect(document.activeElement).toBe(screen.getByTestId("show-list-button"));

        fireEvent.click(screen.getByTestId("show-list-button"));
        expect(panelSize("1")).toBe(22);
        expect(screen.queryByTestId("show-list-button")).toBeNull();
        expect(screen.getByLabelText<HTMLInputElement>("filter").value).toBe("abc");
        expect(localStorage.getItem("genos.listPaneHidden.chat")).toBeNull();
    });

    it("is still hidden after the page is opened again, and comes back at its width", () => {
        const first = render(<Layout />);
        fireEvent.click(screen.getByTestId("hide-list-button"));
        first.unmount();

        render(<Layout />);
        expect(panelSize("1")).toBe(0);
        fireEvent.click(screen.getByTestId("show-list-button"));
        expect(panelSize("1")).toBe(22);
    });

    it("shows no button on a list that no layout wraps (the phone drawers)", () => {
        render(<HideListButton />);
        expect(screen.queryByTestId("hide-list-button")).toBeNull();
    });
});
