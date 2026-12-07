import { describe, expect, it } from "vitest";

import { classifyNavigation, taskIdOf } from "../services/perf/classifyNavigation";
import { isBackgroundRequest } from "../services/perf/classifyRequest";
import { PerfRecorderCore, type PerfSample } from "../services/perf/perfRecorderCore";

const TASKS = "/workspace/tasks/project/1";

/** A recorder already on task 10, then a click on `next` at t = 1000. */
const clickTo = (next: string) => {
    const samples: PerfSample[] = [];
    const core = new PerfRecorderCore((s) => samples.push(s), 0, classifyNavigation);
    core.navigated(`${TASKS}/task/10`, 0);
    core.input(1000);
    core.navigated(next, 1010);
    return { core, samples };
};

describe("drawn_ms and cache on a task switch (MIP-3000)", () => {
    it("times the click to the task on screen, not to the last request", () => {
        const { core, samples } = clickTo(`${TASKS}/task/11`);
        core.mark({ type: "cache", taskId: 11, at: 1150, state: "hit" });
        core.mark({ type: "drawn", taskId: 11, at: 1230 });
        core.request(1050, 2900);
        core.tick(6100);

        expect(samples[0]).toMatchObject({
            kind: "task_switch",
            drawn_ms: 230,
            content_ms: 230,
            settle_ms: 1900,
            cache: "hit",
        });
    });

    it("keeps the first report: a later refresh does not move it", () => {
        const { core, samples } = clickTo(`${TASKS}/task/11`);
        core.mark({ type: "cache", taskId: 11, at: 1500, state: "miss" });
        core.mark({ type: "drawn", taskId: 11, at: 1600 });
        core.mark({ type: "cache", taskId: 11, at: 2000, state: "hit" });
        core.mark({ type: "drawn", taskId: 11, at: 2100 });
        core.tick(6100);

        expect(samples[0]).toMatchObject({ drawn_ms: 600, cache: "miss" });
    });

    it("ignores another task's report and one from before the click", () => {
        const { core, samples } = clickTo(`${TASKS}/task/11`);
        core.mark({ type: "drawn", taskId: 11, at: 900 });
        core.mark({ type: "drawn", taskId: 10, at: 1100 });
        core.mark({ type: "cache", taskId: 10, at: 1100, state: "hit" });
        core.tick(6100);

        expect(samples[0].drawn_ms).toBeNull();
        expect(samples[0].content_ms).toBeNull();
        expect(samples[0]).not.toHaveProperty("cache");
    });

    it("counts a task drawn after the 3 s request window, but not after the next click", () => {
        const slow = clickTo(`${TASKS}/task/11`);
        slow.core.mark({ type: "drawn", taskId: 11, at: 5200 });
        slow.core.tick(6100);
        expect(slow.samples[0].drawn_ms).toBe(4200);

        const left = clickTo(`${TASKS}/task/11`);
        left.core.input(1400);
        left.core.navigated(`${TASKS}/task/12`, 1410);
        left.core.mark({ type: "drawn", taskId: 11, at: 1900 });
        left.core.tick(7000);
        expect(left.samples[0].drawn_ms).toBeNull();
    });

    it("leaves a milestone switch without the two fields", () => {
        const { core, samples } = clickTo(`${TASKS}/milestone/7`);
        core.mark({ type: "drawn", taskId: 7, at: 1100 });
        core.tick(6100);

        expect(samples[0].kind).toBe("task_switch");
        expect(samples[0]).not.toHaveProperty("drawn_ms");
        expect(samples[0]).not.toHaveProperty("cache");
    });

    it("reads the task id out of a task path only", () => {
        expect(taskIdOf(`${TASKS}/task/42`)).toBe(42);
        expect(taskIdOf(`${TASKS}/milestone/42`)).toBeNull();
        expect(taskIdOf(TASKS)).toBeNull();
        expect(taskIdOf("/workspace/notes/my/4")).toBeNull();
    });
});

describe("the Recents bookkeeping is background (MIP-3000)", () => {
    const base = "https://api.example.test/api/v2";

    it.each(["/task/recent/?team_id=1", "/task/recent/open/", "/milestone/favorite/opened/"])(
        "%s",
        (path) => {
            expect(isBackgroundRequest(base + path, base)).toBe(true);
        }
    );

    it.each(["/task/getTask/?task_id=1", "/milestone/favorite/", "/task/recently/"])(
        "%s is still content",
        (path) => {
            expect(isBackgroundRequest(base + path, base)).toBe(false);
        }
    );
});
