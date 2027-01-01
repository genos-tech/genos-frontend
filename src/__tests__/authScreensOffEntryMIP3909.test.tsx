import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { preloadAuthScreen } from "../features/admin/authScreens";
import { screenWhenLoaded } from "../utils/preloadableLazy";

describe("a screen fetched apart from the entry (MIP-3909)", () => {
    it("draws in its first render once it has been preloaded", async () => {
        const load = vi.fn(() => Promise.resolve(() => <p>here</p>));
        const Screen = screenWhenLoaded(load, () => <p>failed</p>);

        await Screen.preload();
        render(<Screen />);

        expect(screen.getByText("here")).toBeInTheDocument();
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("draws nothing until the code is here when nobody preloaded it", async () => {
        const Screen = screenWhenLoaded(
            () => Promise.resolve(() => <p>here</p>),
            () => <p>failed</p>
        );

        const { container } = render(<Screen />);
        expect(container).toBeEmptyDOMElement();
        expect(await screen.findByText("here")).toBeInTheDocument();
    });

    it("keeps a failed fetch for the draw to report", async () => {
        const Screen = screenWhenLoaded(
            () => Promise.reject(new Error("gone")),
            () => <p>failed</p>
        );

        await expect(Screen.preload()).resolves.toBeUndefined();
        render(<Screen />);

        expect(await screen.findByText("failed")).toBeInTheDocument();
    });

    it("knows the addresses that open on such a screen, however they are written", () => {
        expect(preloadAuthScreen("/reset-password")).toBeDefined();
        expect(preloadAuthScreen("/OAuth/Consent/")).toBeDefined();
        expect(preloadAuthScreen("/signin")).toBeUndefined();
        expect(preloadAuthScreen("/workspace/tasks")).toBeUndefined();
    });
});
