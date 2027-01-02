/**
 * The short clips on the public pages (MIP-3219): every file is there and light, one clip plays at
 * a time and only while it is in view, and nothing moves for a visitor who asked for less motion.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import FeaturesPage from "../lp/FeaturesPage";
import { GUIDES } from "../lp/guides/guides";
import { Clip, ClipStill } from "../lp/kit/Clip";
import { CLIP_NAMES, CLIPS, HERO_FILM, ONE_JOB_FILM } from "../lp/kit/clips";

const ROOT = join(process.cwd(), "public", "lp", "clips");

describe("clip files", () => {
    it("every clip has its film and two stills, and no file is left over", () => {
        const wanted = CLIP_NAMES.flatMap((n) => [`${n}.mp4`, `${n}.webp`, `${n}@2x.webp`]);
        expect(readdirSync(ROOT).sort()).toEqual(wanted.sort());
    });

    it("no film is over 800 kB, and no small still over 60 kB", () => {
        const heavy = CLIP_NAMES.filter(
            (n) =>
                statSync(join(ROOT, `${n}.mp4`)).size > 800_000 ||
                statSync(join(ROOT, `${n}.webp`)).size > 60_000
        );
        expect(heavy).toEqual([]);
    });

    it("the home page's two films and their stills are there and light", () => {
        const size = (path: string) => statSync(join(process.cwd(), "public", path)).size;
        for (const film of [HERO_FILM, ONE_JOB_FILM]) {
            expect(size(film.src), film.src).toBeLessThanOrEqual(6_000_000);
            expect(size(film.poster), film.poster).toBeLessThanOrEqual(150_000);
        }
    });

    it("every clip is described in both languages", () => {
        for (const name of CLIP_NAMES) {
            expect(CLIPS[name].en, name).toBeTruthy();
            expect(CLIPS[name].ja, name).toMatch(/[ぁ-んァ-ン一-龠]/);
        }
    });

    it("the docs guides name clips that exist", () => {
        const named = Object.values(GUIDES).flatMap((steps) => steps.flatMap((s) => s.clip ?? []));
        expect(named.length).toBeGreaterThan(0);
        for (const name of named) expect(existsSync(join(ROOT, `${name}.mp4`)), name).toBe(true);
    });
});

describe("playing", () => {
    let show: (el: Element, part: number) => void;
    const played = vi.fn();
    const paused = vi.fn();

    beforeEach(async () => {
        vi.resetModules();
        played.mockClear();
        paused.mockClear();
        vi.stubGlobal(
            "IntersectionObserver",
            class {
                constructor(
                    callback: IntersectionObserverCallback,
                    options?: IntersectionObserverInit
                ) {
                    // A still's own observer (it has a margin) is not the one under test.
                    if (options?.rootMargin) return;
                    show = (target, intersectionRatio) =>
                        act(() =>
                            callback(
                                [{ target, intersectionRatio } as IntersectionObserverEntry],
                                this as unknown as IntersectionObserver
                            )
                        );
                }
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
        vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
            this: HTMLMediaElement
        ) {
            played(this.getAttribute("src"));
            return Promise.resolve();
        });
        vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
            this: HTMLMediaElement
        ) {
            paused(this.getAttribute("src"));
        });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const lessMotion = () =>
        vi.spyOn(window, "matchMedia").mockImplementation(
            (query) =>
                ({
                    matches: query.includes("reduced-motion"),
                    addEventListener() {},
                    removeEventListener() {},
                }) as unknown as MediaQueryList
        );

    /** Fresh modules, so each test starts with its own observer and turns. */
    const renderTwo = async () => {
        const kit = await import("../lp/kit/Clip");
        const { container } = render(
            <>
                <kit.Clip lang="en" name="runway" />
                <kit.Clip lang="en" name="workload" />
            </>
        );
        const [first, second] = container.querySelectorAll(".lp-clip");
        // The film waits for its still.
        for (const still of container.querySelectorAll("img")) fireEvent.load(still);
        return { container, first, second };
    };

    it("loads no film before the clip is in view", async () => {
        const { container, first } = await renderTwo();
        expect(container.querySelector("video")).toBeNull();
        show(first, 0.25);
        expect(container.querySelector("video")).toBeNull();
        show(first, 0.75);
        expect(container.querySelectorAll("video")).toHaveLength(1);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("fetches a still only when it is near, except above the fold", () => {
        render(
            <>
                <Clip lang="en" name="runway" />
                <Clip lang="en" name="workload" priority />
            </>
        );
        const src = screen.getAllByRole("img").map((img) => img.getAttribute("src"));
        expect(src).toEqual([null, "/lp/clips/workload.webp"]);
    });

    it("plays one clip at a time, and the next when it shows clearly more", async () => {
        const { container, first, second } = await renderTwo();
        show(first, 1);
        show(second, 1);
        expect(container.querySelectorAll("video")).toHaveLength(1);
        show(first, 0.75);
        expect(paused).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
        expect(played).toHaveBeenLastCalledWith("/lp/clips/workload.mp4");
    });

    it("the pause button stops it and lets another clip play", async () => {
        const { first, second } = await renderTwo();
        show(first, 1);
        show(second, 1);
        fireEvent.click(screen.getAllByRole("button", { name: /^Pause/ })[0]);
        expect(paused).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
        expect(played).toHaveBeenLastCalledWith("/lp/clips/workload.mp4");
        fireEvent.click(screen.getByRole("button", { name: /^Play/ }));
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("a clip the visitor starts keeps playing beside one that shows more", async () => {
        const { first, second } = await renderTwo();
        show(first, 1);
        show(second, 0.5);
        fireEvent.click(screen.getByRole("button", { name: /^Play/ }));
        expect(played).toHaveBeenLastCalledWith("/lp/clips/workload.mp4");
        show(first, 0.75);
        show(first, 1);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/workload.mp4");
        show(second, 0);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("the play button works on a clip that shows only its top", async () => {
        const { first } = await renderTwo();
        show(first, 0.25);
        expect(played).not.toHaveBeenCalled();
        fireEvent.click(screen.getAllByRole("button", { name: /^Play/ })[0]);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("plays nothing on the page while a clip is open large", async () => {
        const { first, second } = await renderTwo();
        show(first, 1);
        show(second, 1);
        played.mockClear();
        fireEvent.click(screen.getAllByRole("button", { name: /^Enlarge/ })[0]);
        expect(paused).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
        expect(played).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Close", hidden: true }));
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("a film that does not load gives its turn to the next clip", async () => {
        const { container, first, second } = await renderTwo();
        show(first, 1);
        show(second, 1);
        fireEvent.error(container.querySelector("video")!);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/workload.mp4");
    });

    it("starts nothing by itself under reduced motion; the play button does", async () => {
        lessMotion();
        const { container, first } = await renderTwo();
        show(first, 1);
        expect(container.querySelector("video")).toBeNull();
        fireEvent.click(screen.getAllByRole("button", { name: /^Play/ })[0]);
        expect(played).toHaveBeenLastCalledWith("/lp/clips/runway.mp4");
    });

    it("shows the play button again when the browser refuses to start", async () => {
        vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(
            new DOMException("no", "NotAllowedError")
        );
        const { first } = await renderTwo();
        show(first, 1);
        expect(await screen.findByRole("button", { name: /^Play/ })).toBeTruthy();
    });
});

describe("the large view", () => {
    it("opens from a card's still and closes again; the still says the plan", () => {
        render(<ClipStill badge="Pro" lang="en" name="thread-to-plan" />);
        const still = screen.getByRole("button", { name: /\(Pro\)$/ });
        expect(document.querySelector("video")).toBeNull();
        fireEvent.click(still);
        expect(document.querySelector("dialog video")?.getAttribute("src")).toBe(
            "/lp/clips/thread-to-plan.mp4"
        );
        fireEvent.click(document.querySelector("dialog button")!);
        expect(document.querySelector("dialog")).toBeNull();
    });

    it("opens from a playing clip", () => {
        render(<Clip lang="ja" name="runway" />);
        fireEvent.click(screen.getByRole("button", { name: /^拡大/ }));
        expect(document.querySelector("dialog video")).toBeTruthy();
    });
});

describe("a clip that leads to a film", () => {
    const open = () => document.querySelector("dialog video");
    const hero = () => render(<Clip film={HERO_FILM} lang="en" name="hero-loop" />);

    it("plays the whole film with sound, once, under the music's credit", () => {
        hero();
        expect(screen.queryByRole("button", { name: /^Enlarge/ })).toBeNull();
        expect(open()).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /^Full film/ }));
        const video = open() as HTMLVideoElement;
        expect(video.getAttribute("src")).toBe(HERO_FILM.src);
        expect([video.muted, video.loop, video.autoplay]).toEqual([false, false, true]);
        const credit = document.querySelector("dialog .lp-clip-dialog__credit");
        expect(credit?.textContent).toBe(
            'Music: "Inspired" Kevin MacLeod (incompetech.com), CC BY 4.0'
        );
        fireEvent.click(document.querySelector("dialog button")!);
        expect(open()).toBeNull();
    });

    it("opens from a click on the picture, but not from its pause button", () => {
        hero();
        fireEvent.click(screen.getByRole("button", { name: /^(Pause|Play)/ }));
        expect(open()).toBeNull();
        fireEvent.click(document.querySelector(".lp-clip__open")!);
        expect(open()).toBeTruthy();
    });
});

describe("/features-guide", () => {
    it("has the four task graph views, and Pro beside the plan-from-a-thread clip", () => {
        vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
        render(
            <MemoryRouter>
                <FeaturesPage />
            </MemoryRouter>
        );
        const tabs = screen.getAllByRole("tab");
        expect(tabs.map((t) => t.textContent)).toEqual([
            "Line map",
            "Runway",
            "Workload",
            "Graph",
        ]);
        fireEvent.click(tabs[2]);
        expect(screen.getByRole("tabpanel").querySelector("img")?.getAttribute("alt")).toBe(
            CLIPS.workload.en
        );
        expect(screen.getByRole("button", { name: /thread.*\(Pro\)$/ }).textContent).toBe("Pro");
        vi.restoreAllMocks();
    });
});
