/** Each blurred picture has a processor of its own, and one that cannot start leaves nothing. */
import { describe, expect, it, vi } from "vitest";

import { createBlur } from "../blur";

const made = vi.hoisted(() => [] as { name: string; destroy: ReturnType<typeof vi.fn> }[]);
vi.mock("@livekit/track-processors", () => ({
    BackgroundProcessor: (_: unknown, name: string) => {
        const destroy = vi.fn(async () => undefined);
        made.push({ name, destroy });
        return {
            transformer: { destroy },
            init: async () => {
                const canvas = document.createElement("canvas");
                canvas.dataset.livekitProcessor = name;
                document.body.appendChild(canvas);
                throw new Error("no model");
            },
        };
    },
}));

describe("createBlur", () => {
    it("never shares a canvas between two pictures", () => {
        createBlur();
        createBlur();
        const [one, two] = made.slice(-2);
        expect(one.name).toBeTruthy();
        expect(one.name).not.toBe(two.name);
    });

    it("lets go of what it made when it cannot start", async () => {
        const processor = createBlur();
        await expect(processor.init({} as never)).rejects.toThrow("no model");
        expect(made.at(-1)!.destroy).toHaveBeenCalled();
        expect(document.querySelector("canvas")).toBeNull();
    });
});
