/** MIP-3897: every file the blur needs is one Genos serves itself. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { TASKS_VISION_DIR, TASKS_VISION_FILES } from "../features/huddle/blurFiles";

const ROOT = process.cwd();
const PACKAGE = join(ROOT, "node_modules/@mediapipe/tasks-vision");
const read = (path: string) => readFileSync(join(ROOT, path));

describe("the blur's files", () => {
    it("are under the version of the package installed, so a new one gets new addresses", () => {
        const { version } = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8"));
        expect(TASKS_VISION_DIR).toBe(`assets/tasks-vision-${version}`);
    });

    it("are the package's own", () => {
        for (const file of TASKS_VISION_FILES) {
            expect(existsSync(join(PACKAGE, "wasm", file)), file).toBe(true);
        }
    });

    it("include the model, the one its README names", () => {
        const model = read("src/features/huddle/models/selfie_segmenter.tflite");
        const sha = createHash("sha256").update(model).digest("hex");
        expect(read("src/features/huddle/models/README.md").toString()).toContain(sha);
    });

    it("are never asked of another host", () => {
        const source = read("src/features/huddle/background.ts").toString();
        expect(source).toContain("tasksVisionFileSet");
        expect(source).toContain("modelAssetPath");
        expect(source).not.toMatch(/https?:\/\//);
    });
});
