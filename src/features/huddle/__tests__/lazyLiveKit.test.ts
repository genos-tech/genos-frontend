import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** LiveKit and the call screens are fetched when a huddle opens. One static import undoes it. */
const SRC = join(process.cwd(), "src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
    (file) => /\.tsx?$/.test(file) && !file.includes("__tests__")
);
const importers = (what: RegExp) =>
    files
        .filter((file) => what.test(readFileSync(join(SRC, file), "utf8")))
        .map((file) => file.replace(/\\/g, "/"))
        .sort();

describe("LiveKit stays off the first download", () => {
    it("one file imports it", () => {
        expect(importers(/from "livekit-client"|import\("livekit-client"\)/)).toEqual([
            "features/huddle/huddleRoom.ts",
        ]);
    });

    it("the call is reached by a dynamic import only", () => {
        expect(importers(/from "\.\/huddleRoom"/)).toEqual(["features/huddle/callController.ts"]);
        // These are fetched with the call itself.
        expect(importers(/from ".*\/callController"/)).toEqual([
            "features/huddle/DeviceMenu.tsx",
            "features/huddle/HuddleBar.tsx",
            "features/huddle/HuddleCall.tsx",
            "features/huddle/HuddleControls.tsx",
            "features/huddle/HuddlePreview.tsx",
<<<<<<< HEAD
            "features/huddle/callMessage.ts",
        ]);
        // What draws the call's windows, and so comes with it.
        expect(importers(/from "\.\/(callMessage|HuddleMessage|HuddleCallHeader)"/)).toEqual([
            "features/huddle/HuddleBar.tsx",
            "features/huddle/HuddleCallHeader.tsx",
            "features/huddle/HuddleFullView.tsx",
            "features/huddle/HuddleMessage.tsx",
            "features/huddle/HuddleMiniWindow.tsx",
||||||| b12a0c6b6
=======
            "features/huddle/callKeys.ts",
            "features/huddle/useMutedSpeech.ts",
>>>>>>> origin/huddle-controls
        ]);
        expect(importers(/from ".*\/(HuddleCall|HuddleBar|HuddleControls)"/)).toEqual([
            "features/huddle/HuddleAllowDialog.tsx",
            "features/huddle/HuddleBar.tsx",
            "features/huddle/HuddleCall.tsx",
            "features/huddle/HuddleCallHeader.tsx",
            "features/huddle/HuddleFullView.tsx",
            "features/huddle/HuddleMessage.tsx",
            "features/huddle/HuddleMiniWindow.tsx",
            "features/huddle/HuddlePreview.tsx",
            "features/huddle/MiniWindowControl.tsx",
            "features/huddle/SignalControls.tsx",
        ]);
        expect(importers(/import\("\.\/callController"\)/)).toEqual(["features/huddle/huddle.ts"]);
    });
});
