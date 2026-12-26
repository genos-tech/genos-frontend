/** Each background has a processor of its own, and one that cannot start leaves nothing. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBackground, switchBackground } from "../background";
import { PICTURE_URLS } from "../backgrounds";

type Options = { mode: string; imagePath?: string };
const made = vi.hoisted(
    () =>
        [] as {
            name: string;
            options: { mode: string; imagePath?: string };
            destroy: ReturnType<typeof vi.fn>;
            switchTo: ReturnType<typeof vi.fn>;
        }[]
);
/** What the library's start does: fails, or loads the picture, or only logs that it did not. */
const start = vi.hoisted(() => ({ does: "load" as "load" | "throw" | "noPicture" }));
vi.mock("@livekit/track-processors", () => ({
    BackgroundProcessor: (options: Options, name: string) => {
        const destroy = vi.fn(async () => undefined);
        const switchTo = vi.fn(async () => undefined);
        made.push({ name, options, destroy, switchTo });
        const transformer = {
            destroy,
            options,
            backgroundImageAndPath: null as null | { path: string },
        };
        return {
            transformer,
            switchTo,
            init: async () => {
                const canvas = document.createElement("canvas");
                canvas.dataset.livekitProcessor = name;
                document.body.appendChild(canvas);
                if (start.does === "throw") throw new Error("no model");
                if (start.does === "load" && options.imagePath) {
                    transformer.backgroundImageAndPath = { path: options.imagePath };
                }
            },
        };
    },
}));

beforeEach(() => {
    start.does = "load";
    document.body.replaceChildren();
});

describe("createBackground", () => {
    it("blurs, or puts the chosen picture there, from Genos itself", () => {
        createBackground("blur");
        expect(made.at(-1)!.options).toMatchObject({ mode: "background-blur" });
        createBackground("hills");
        const { options } = made.at(-1)!;
        expect(options).toMatchObject({
            mode: "virtual-background",
            imagePath: PICTURE_URLS.hills,
        });
        expect(options.imagePath).not.toMatch(/^(https?:)?\/\/|^data:/);
    });

    it("never shares a canvas between two pictures", () => {
        createBackground("blur");
        createBackground("blur");
        const [one, two] = made.slice(-2);
        expect(one.name).toBeTruthy();
        expect(one.name).not.toBe(two.name);
    });

    it("lets go of what it made when it cannot start", async () => {
        start.does = "throw";
        const processor = createBackground("blur");
        await expect(processor.init({} as never)).rejects.toThrow("no model");
        expect(made.at(-1)!.destroy).toHaveBeenCalled();
        expect(document.querySelector("canvas")).toBeNull();
    });

    it("does not start when its picture did not load", async () => {
        start.does = "noPicture";
        const processor = createBackground("window");
        await expect(processor.init({} as never)).rejects.toThrow("did not load");
        expect(made.at(-1)!.destroy).toHaveBeenCalled();
        expect(document.querySelector("canvas")).toBeNull();
    });

    it("starts with its picture loaded", async () => {
        await expect(createBackground("window").init({} as never)).resolves.toBeUndefined();
    });

    it("changes a running one to another picture or to blur", async () => {
        const processor = createBackground("blur");
        await switchBackground(processor, "shelves");
        expect(made.at(-1)!.switchTo).toHaveBeenLastCalledWith({
            mode: "virtual-background",
            imagePath: PICTURE_URLS.shelves,
        });
        await switchBackground(processor, "blur");
        expect(made.at(-1)!.switchTo).toHaveBeenLastCalledWith({ mode: "background-blur" });
    });
});
