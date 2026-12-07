import { taskIdOf, type PerfNavigationKind } from "./classifyNavigation";
import type { PerfMark, TaskCacheState } from "./perfMarks";

/**
 * Timing logic for the real-session recorder (MIP-957), with no browser APIs
 * in it: the wiring feeds it events and a clock, so the rules can be tested
 * with a synthetic timeline.
 *
 * For each navigation-type interaction it produces ONE sample:
 *
 *  - `paint_ms`   click → next paint (the Event Timing duration of the click),
 *                 null when the browser reported none (under 16 ms, or no
 *                 Event Timing support).
 *  - `settle_ms`  click → the end of the last long task or API response that
 *                 started inside the window. null when nothing happened.
 *  - `content_ms` the same, but a request flagged `background` (GitHub, the
 *                 presence heartbeat, runtime config: nothing a click waits
 *                 for) does not count, so it says when the content was ready
 *                 rather than when the last bit of traffic ended. Long tasks
 *                 always count. `settle_ms` is unchanged, so builds recorded
 *                 before this field stay comparable. null when nothing but
 *                 background traffic happened.
 *  - `blocked_ms` long-task time inside the window; `longest_ms` the worst one.
 *  - `requests`   API requests started inside the window.
 *
 * A `task_open` / `task_switch` onto a task (not a milestone) also carries
 * what the pane reported (MIP-3000, see `perfMarks`):
 *
 *  - `drawn_ms`   click → the task on screen. null when it never got there
 *                 before the sample was finalized or the next click.
 *  - `cache`      `hit` | `partial` | `miss`; absent when no load reported.
 *
 * Plus an `idle_minute` sample for every full minute with no input, so the
 * once-a-minute refresh churn (MIP-960) is measured too.
 *
 * And ONE `boot` sample per page load that lands in the app (MIP-2717): the
 * window starts at the navigation start (t = 0), not at a click, and is
 * `BOOT_WINDOW_MS` long. Its fields mean the same things (long tasks and API
 * requests in the window, `content_ms` without background traffic), except:
 *
 *  - `paint_ms`  first contentful paint (what the boot screen first showed),
 *                not an input's Event Timing duration.
 *  - `shell_ms`  navigation start → the boot gate opened and the app shell
 *                was drawn (null when it had not by the end of the window).
 *  - `warm`      1 when IndexedDB held this team's data at the start (the
 *                shell then draws from the cache), 0 when it was cold.
 *
 * `shell_ms` and `warm` exist only on `boot` samples.
 *
 * The window is fixed (`WINDOW_MS`) and the sample is finalized a little later
 * (`FINALIZE_AFTER_MS`) so slow responses to requests started inside it are
 * counted. A new interaction closes the previous window early.
 */

export type PerfKind = PerfNavigationKind | "idle_minute" | "boot";

export interface PerfSample {
    kind: PerfKind;
    paint_ms: number | null;
    settle_ms: number | null;
    content_ms: number | null;
    blocked_ms: number;
    longest_ms: number;
    requests: number;
    window_ms: number;
    /** `boot` only. */
    shell_ms?: number | null;
    /** `boot` only: 1 = warm cache, 0 = cold. */
    warm?: 0 | 1;
    /** A task open or switch only. */
    drawn_ms?: number | null;
    /** A task open or switch only. */
    cache?: TaskCacheState;
}

export const WINDOW_MS = 3000;
export const FINALIZE_AFTER_MS = 5000;
/** A page load takes longer to settle than a click: cold boots hold the shell for up to 8 s. */
export const BOOT_WINDOW_MS = 12_000;
export const BOOT_FINALIZE_AFTER_MS = 14_000;
export const IDLE_WINDOW_MS = 60_000;
/** A route change this soon after an input event is attributed to it. */
export const RECENT_INPUT_MS = 2500;

const KEEP_MS = IDLE_WINDOW_MS + FINALIZE_AFTER_MS + 5000;
const MAX_MS = 600_000;

interface Span {
    start: number;
    end: number;
}

interface RequestSpan extends Span {
    /** Traffic no click waits for: kept in `requests` and `settle_ms`, left out of `content_ms`. */
    background: boolean;
}

interface Open {
    kind: PerfNavigationKind | "boot";
    t0: number;
    /** Set when a later interaction closed this window early. */
    closedAt: number | null;
    windowMs: number;
    finalizeAfterMs: number;
    /** `boot` only. */
    warm?: boolean;
    /** The task a `task_open` / `task_switch` went to. */
    taskId?: number | null;
}

const clampInt = (n: number): number => Math.max(0, Math.min(MAX_MS, Math.round(n)));

export class PerfRecorderCore {
    private longTasks: Span[] = [];
    private requests: RequestSpan[] = [];
    private paints: { t: number; d: number }[] = [];
    private marks: PerfMark[] = [];
    private lastInputAt = -Infinity;
    private open: Open[] = [];
    private lastPath: string | null = null;
    private firstPaintAt: number | null = null;
    private shellAt: number | null = null;

    private idleStart: number;
    private idleDirty = false;
    private visible = true;

    constructor(
        private readonly emit: (sample: PerfSample) => void,
        now: number,
        private readonly classify: (prev: string | null, next: string) => PerfNavigationKind | null
    ) {
        this.idleStart = now;
    }

    input(t: number): void {
        this.lastInputAt = t;
        this.idleDirty = true;
    }

    longTask(start: number, duration: number): void {
        this.longTasks.push({ start, end: start + duration });
    }

    request(start: number, end: number, background = false): void {
        this.requests.push({ start, end, background });
    }

    paint(t: number, duration: number): void {
        this.paints.push({ t, d: duration });
    }

    /** What the task pane reported, in the same clock as everything else. */
    mark(mark: PerfMark): void {
        this.marks.push(mark);
    }

    /** The browser's first contentful paint, in the same clock as `boot`'s `t0`. */
    firstContentfulPaint(t: number): void {
        if (this.firstPaintAt === null) this.firstPaintAt = t;
    }

    /** A page load that landed in the app began at `t0` (the navigation start). */
    boot(t0: number, warm: boolean): void {
        if (this.open.some((o) => o.kind === "boot")) return;
        this.open.push({
            kind: "boot",
            t0,
            closedAt: null,
            windowMs: BOOT_WINDOW_MS,
            finalizeAfterMs: BOOT_FINALIZE_AFTER_MS,
            warm,
        });
        this.idleDirty = true;
    }

    /** The boot gate opened and the shell was drawn. Only the first call counts. */
    shellReady(t: number): void {
        if (this.shellAt === null) this.shellAt = t;
    }

    /**
     * The tab was hidden or shown. Hidden time is not measured (browsers
     * throttle a hidden tab), so a minute that touched it is skipped, and the
     * next minute starts when the tab is shown again.
     */
    setVisible(visible: boolean, now: number): void {
        const wasVisible = this.visible;
        this.visible = visible;
        if (!visible) {
            this.idleDirty = true;
        } else if (!wasVisible) {
            this.idleStart = now;
            this.idleDirty = false;
        }
    }

    /** The router moved to `nextPath` at time `now`. */
    navigated(nextPath: string, now: number): void {
        const prev = this.lastPath;
        this.lastPath = nextPath;
        const kind = this.classify(prev, nextPath);
        if (!kind) return;
        if (now - this.lastInputAt > RECENT_INPUT_MS) return;

        const t0 = this.lastInputAt;
        for (const o of this.open) if (o.closedAt === null) o.closedAt = t0;
        this.open.push({
            kind,
            t0,
            closedAt: null,
            windowMs: WINDOW_MS,
            finalizeAfterMs: FINALIZE_AFTER_MS,
            taskId: kind === "task_open" || kind === "task_switch" ? taskIdOf(nextPath) : null,
        });
        this.idleDirty = true;
    }

    /** When `tick` next has something to do, or null. */
    nextDueAt(): number | null {
        const dues = this.open.map((o) => o.t0 + o.finalizeAfterMs);
        dues.push(this.idleStart + IDLE_WINDOW_MS);
        return Math.min(...dues);
    }

    tick(now: number): void {
        const still: Open[] = [];
        for (const o of this.open) {
            if (now >= o.t0 + o.finalizeAfterMs) this.emit(this.finalize(o));
            else still.push(o);
        }
        this.open = still;

        if (now >= this.idleStart + IDLE_WINDOW_MS) {
            const start = this.idleStart;
            const quiet =
                !this.idleDirty &&
                this.visible &&
                this.open.length === 0 &&
                this.lastInputAt < start;
            if (quiet) this.emit(this.idleSample(start, start + IDLE_WINDOW_MS));
            this.idleStart = now;
            this.idleDirty = !this.visible;
        }

        const cutoff = now - KEEP_MS;
        this.longTasks = this.longTasks.filter((s) => s.end >= cutoff);
        this.requests = this.requests.filter((s) => s.end >= cutoff);
        this.paints = this.paints.filter((p) => p.t >= cutoff);
        this.marks = this.marks.filter((m) => m.at >= cutoff);
    }

    private finalize(o: Open): PerfSample {
        const windowEnd = Math.min(o.t0 + o.windowMs, o.closedAt ?? Infinity);
        const tasks = this.longTasks.filter((s) => s.start >= o.t0 && s.start < windowEnd);
        const reqs = this.requests.filter((s) => s.start >= o.t0 && s.start < windowEnd);

        const blocked = tasks.reduce((sum, s) => sum + (Math.min(s.end, windowEnd) - s.start), 0);
        const longest = tasks.reduce((m, s) => Math.max(m, s.end - s.start), 0);
        const ends = [...tasks.map((s) => s.end), ...reqs.map((s) => s.end)];
        const contentEnds = [
            ...tasks.map((s) => s.end),
            ...reqs.filter((s) => !s.background).map((s) => s.end),
        ];

        if (o.kind === "boot") {
            const shell =
                this.shellAt !== null && this.shellAt - o.t0 <= o.windowMs
                    ? this.shellAt - o.t0
                    : null;
            return {
                kind: "boot",
                paint_ms: this.firstPaintAt === null ? null : clampInt(this.firstPaintAt - o.t0),
                settle_ms: ends.length ? clampInt(Math.max(...ends) - o.t0) : null,
                content_ms: contentEnds.length ? clampInt(Math.max(...contentEnds) - o.t0) : null,
                blocked_ms: clampInt(blocked),
                longest_ms: clampInt(longest),
                requests: reqs.length,
                window_ms: clampInt(windowEnd - o.t0),
                shell_ms: shell === null ? null : clampInt(shell),
                warm: o.warm ? 1 : 0,
            };
        }

        const events = this.paints.filter((p) => p.t >= o.t0 - 100 && p.t <= o.t0 + 1000);
        const paint = events.length ? Math.max(...events.map((p) => p.d)) : null;

        const pane = this.taskPane(o);
        // For a task, content is the moment the pane drew it, from this device or the server;
        // what refreshes behind it is in `settle_ms` (MIP-3000). Elsewhere it is still the end
        // of the foreground work.
        const contentEnd = contentEnds.length ? clampInt(Math.max(...contentEnds) - o.t0) : null;
        return {
            kind: o.kind,
            paint_ms: paint === null ? null : clampInt(paint),
            settle_ms: ends.length ? clampInt(Math.max(...ends) - o.t0) : null,
            content_ms: o.taskId == null ? contentEnd : (pane.drawn_ms ?? null),
            blocked_ms: clampInt(blocked),
            longest_ms: clampInt(longest),
            requests: reqs.length,
            window_ms: clampInt(windowEnd - o.t0),
            ...pane,
        };
    }

    /**
     * The pane's own report for a task open or switch. Marks are taken up to
     * the next click or the moment the sample is finalized, not only inside the
     * request window: a slow task is drawn after it.
     */
    private taskPane(o: Open): Pick<PerfSample, "drawn_ms" | "cache"> {
        if (o.taskId == null) return {};
        const until = Math.min(o.t0 + o.finalizeAfterMs, o.closedAt ?? Infinity);
        const mine = this.marks.filter(
            (m) => m.taskId === o.taskId && m.at >= o.t0 && m.at < until
        );
        const drawn = mine.find((m) => m.type === "drawn");
        const cache = mine.find((m) => m.type === "cache");
        return {
            drawn_ms: drawn ? clampInt(drawn.at - o.t0) : null,
            ...(cache ? { cache: cache.state } : {}),
        };
    }

    private idleSample(start: number, end: number): PerfSample {
        const tasks = this.longTasks.filter((s) => s.start >= start && s.start < end);
        const reqs = this.requests.filter((s) => s.start >= start && s.start < end);
        return {
            kind: "idle_minute",
            paint_ms: null,
            settle_ms: null,
            content_ms: null,
            blocked_ms: clampInt(
                tasks.reduce((sum, s) => sum + (Math.min(s.end, end) - s.start), 0)
            ),
            longest_ms: clampInt(tasks.reduce((m, s) => Math.max(m, s.end - s.start), 0)),
            requests: reqs.length,
            window_ms: clampInt(end - start),
        };
    }
}
