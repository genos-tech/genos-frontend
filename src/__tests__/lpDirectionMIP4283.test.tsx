// The public pages that exist in English and Japanese only read left to right, whatever the app's
// language turned the document into. Those with the app's own words keep its direction (MIP-4283).

import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { LpShell } from "../lp/kit/LpShell";

afterEach(cleanup);

const root = (followsApp?: boolean) => {
    render(
        <MemoryRouter initialEntries={["/developers"]}>
            <LpShell active="developers" followsApp={followsApp}>
                {() => <p>Run the two plugin commands.</p>}
            </LpShell>
        </MemoryRouter>
    );
    return document.querySelector(".lp-root")!;
};

describe("the direction of a public page", () => {
    it("is left to right by itself", () => {
        expect(root().getAttribute("dir")).toBe("ltr");
    });

    it("is the app's where the page has the app's words", () => {
        expect(root(true).hasAttribute("dir")).toBe(false);
    });
});
