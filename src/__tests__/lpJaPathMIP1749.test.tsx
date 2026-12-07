import { act } from "react";
import { render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter, Route } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";
import { LangPathRoutes } from "../lp/LangPathRoutes";
import { pathInLang, useLpLang } from "../lp/lpLang";
import { routeFor, splitJaPrefix } from "../lp/seo/routes";

const at = (path: string) => window.history.replaceState({}, "", path);

beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
});
afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    at("/");
});

describe("splitJaPrefix", () => {
    it("takes /ja off a path and keeps the rest", () => {
        expect(splitJaPrefix("/ja/plans")).toEqual({ ja: true, path: "/plans" });
        expect(splitJaPrefix("/ja")).toEqual({ ja: true, path: "/" });
        expect(splitJaPrefix("/ja/")).toEqual({ ja: true, path: "/" });
        expect(splitJaPrefix("/JA/Plans/")).toEqual({ ja: true, path: "/Plans" });
        expect(splitJaPrefix("/ja/docs/chat")).toEqual({ ja: true, path: "/docs/chat" });
    });

    it("does not treat a path that merely starts with ja as prefixed", () => {
        expect(splitJaPrefix("/jam")).toEqual({ ja: false, path: "/jam" });
        expect(splitJaPrefix("/jaguar/x")).toEqual({ ja: false, path: "/jaguar/x" });
        expect(splitJaPrefix("/plans")).toEqual({ ja: false, path: "/plans" });
    });

    it("lets routeFor answer for a prefixed public page only", () => {
        expect(routeFor("/ja/plans")?.path).toBe("/plans");
        expect(routeFor("/ja")?.path).toBe("/");
        expect(routeFor("/ja/signin")).toBeUndefined();
        expect(routeFor("/ja/workspace")).toBeUndefined();
    });
});

describe("pathInLang", () => {
    it("moves a toggle page between its two addresses", () => {
        expect(pathInLang("/plans", "ja")).toBe("/ja/plans");
        expect(pathInLang("/ja/plans", "en")).toBe("/plans");
        expect(pathInLang("/", "ja")).toBe("/ja");
        expect(pathInLang("/ja", "en")).toBe("/");
        expect(pathInLang("/docs/chat", "ja")).toBe("/ja/docs/chat");
    });

    it("leaves a page without a toggle alone", () => {
        expect(pathInLang("/privacy", "ja")).toBe("/privacy");
        expect(pathInLang("/developers", "ja")).toBe("/developers");
        expect(pathInLang("/blog/some-post", "ja")).toBe("/blog/some-post");
        expect(pathInLang("/signin", "ja")).toBe("/signin");
    });
});

describe("useLpLang on a /ja address", () => {
    it("opens in Japanese whatever the browser and a stored choice say", () => {
        localStorage.setItem(LOCALE_STORAGE_KEY, "en");
        at("/ja/plans");
        const { result } = renderHook(() => useLpLang());
        expect(result.current.lang).toBe("ja");
        // The stored choice is not overwritten; the CTA still carries the language.
        expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
        expect(result.current.appHref("https://genosai.dev/signup")).toBe(
            "https://genosai.dev/signup?lang=ja"
        );
    });

    it("keeps the choice for the next page when nothing was stored", () => {
        at("/ja");
        renderHook(() => useLpLang());
        expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
    });

    it("does not read /ja/signin as a Japanese page", () => {
        at("/ja/signin");
        const { result } = renderHook(() => useLpLang());
        expect(result.current.lang).toBe("en");
    });

    it("rewrites the address when the toggle is used", () => {
        at("/plans?x=1#top");
        const { result } = renderHook(() => useLpLang());
        act(() => result.current.setLang("ja"));
        expect(window.location.pathname + window.location.search + window.location.hash).toBe(
            "/ja/plans?x=1#top"
        );
        act(() => result.current.setLang("en"));
        expect(window.location.pathname).toBe("/plans");
    });
});

describe("LangPathRoutes", () => {
    const tree = (initial: string) => (
        <MemoryRouter initialEntries={[initial]}>
            <LangPathRoutes>
                <Route element={<p>plans page</p>} path="/plans" />
                <Route element={<p>home page</p>} path="/" />
                <Route element={<p>signin page</p>} path="/signin" />
                <Route element={<p>not found</p>} path="*" />
            </LangPathRoutes>
        </MemoryRouter>
    );

    it("answers /ja/<page> with the page and /ja with home", () => {
        const { unmount } = render(tree("/ja/plans"));
        expect(screen.getByText("plans page")).toBeTruthy();
        unmount();
        render(tree("/ja"));
        expect(screen.getByText("home page")).toBeTruthy();
    });

    it("still answers the plain addresses", () => {
        render(tree("/plans"));
        expect(screen.getByText("plans page")).toBeTruthy();
    });

    it("does not put the sign-in page under /ja", () => {
        render(tree("/ja/signin"));
        expect(screen.getByText("not found")).toBeTruthy();
    });
});
