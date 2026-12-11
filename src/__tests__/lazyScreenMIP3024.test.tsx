/**
 * A lazy screen whose code cannot be fetched says so in its place, and the app stays up
 * (MIP-3024).
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Component, Suspense, type ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PanelLoadFailed, ScreenLoadFailed } from "../components/ui/feedback/ScreenLoadFailed";
import { lazyScreen } from "../utils/preloadableLazy";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

class Outer extends Component<{ children?: ReactNode }, { caught: boolean }> {
    state = { caught: false };

    static getDerivedStateFromError() {
        return { caught: true };
    }

    render() {
        return this.state.caught ? <span>outer boundary</span> : this.props.children;
    }
}

const gone = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module"));

const draw = (node: ReactNode) =>
    render(
        <Outer>
            <nav>the rest of the app</nav>
            <Suspense fallback="loading">{node}</Suspense>
        </Outer>
    );

describe("lazyScreen", () => {
    it.each([
        ["a screen", ScreenLoadFailed],
        ["a panel", PanelLoadFailed],
    ])("draws the failure in place of %s and keeps the rest", async (_name, Failed) => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const Screen = lazyScreen<() => null>(gone, Failed);

        draw(<Screen />);

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load this page");
        expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
        expect(screen.getByText("the rest of the app")).toBeInTheDocument();
    });

    it("reloads only when asked", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const reload = vi.fn();
        vi.spyOn(window, "location", "get").mockReturnValue({
            ...window.location,
            reload,
        });
        const Screen = lazyScreen<() => null>(gone, ScreenLoadFailed);

        draw(<Screen />);

        const button = await screen.findByRole("button", { name: "Reload" });
        expect(reload).not.toHaveBeenCalled();
        await userEvent.click(button);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("passes the props to the screen, and to the failure", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const Hello = ({ name }: { name: string }) => <span>hello {name}</span>;
        const Failed = ({ name }: { name: string }) => <span>no {name}</span>;
        const Arrives = lazyScreen(() => Promise.resolve({ default: Hello }), Failed);
        const Missing = lazyScreen<typeof Hello>(gone, Failed);

        draw(
            <>
                <Arrives name="there" />
                <Missing name="luck" />
            </>
        );

        expect(await screen.findByText("no luck")).toBeInTheDocument();
        expect(screen.getByText("hello there")).toBeInTheDocument();
    });

    it("leaves a fault inside a screen that arrived to the boundaries above", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const Broken = (): null => {
            throw new Error("a bug in the screen");
        };
        const Screen = lazyScreen(() => Promise.resolve({ default: Broken }), ScreenLoadFailed);

        draw(<Screen />);

        expect(await screen.findByText("outer boundary")).toBeInTheDocument();
    });
});

describe("lazy screens", () => {
    it("all go through the helper that handles a missing chunk", () => {
        const src = resolve(__dirname, "..");
        const bare = (readdirSync(src, { recursive: true }) as string[])
            .filter((file) => /\.tsx?$/.test(file) && !file.startsWith("__tests__"))
            .filter((file) => file !== "utils/preloadableLazy.ts")
            .filter((file) =>
                /import[^;]*\{[^}]*\blazy\b[^}]*\}\s*from "react"|React\.lazy\(\(/.test(
                    readFileSync(resolve(src, file), "utf8").replace(/^\s*\/\/.*$/gm, "")
                )
            );

        expect(bare).toEqual([]);
    });
});
