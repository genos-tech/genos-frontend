// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AgentPresenceChip } from "../features/tasks/components/AgentPresenceChip";
import { resetAgentPresenceStore } from "../features/tasks/services/agentPresenceStore";
import {
    activeAgents,
    parseAgentPresence,
    presenceOpacity,
} from "../features/tasks/utils/agentPresence";
import { I18nProvider } from "../i18n";

const NOW = Date.parse("2026-12-18T10:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
// The real row of genos-api #1714 (origin/services/task_presence.rest_rows, asserted key by key
// in its test_batch_route_and_privacy): {app, userId, userName, lastSeen, lastOp, isYou}.
const entry = (min: number, extra: Record<string, unknown> = {}) => ({
    app: "claude",
    userId: "11111111-1111-4111-8111-111111111111",
    userName: "Demo Member",
    lastSeen: ago(min),
    lastOp: "write",
    isYou: true,
    ...extra,
});
// The batch route answer: {"tasks": {"<task id>": [rows]}}, only tasks with a session.
const batchAnswer = { tasks: { "7": [entry(2)] } };

const apiGet = vi.hoisted(() => vi.fn());
vi.mock("../context/authState", async (orig) => ({
    ...(await orig<object>()),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../services/api", () => ({ authApi: () => ({ get: apiGet }) }));

describe("agent presence (MIP-3284)", () => {
    beforeEach(() => {
        resetAgentPresenceStore();
        apiGet.mockReset();
        localStorage.setItem("teamId", "team-1");
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });
    afterEach(() => vi.useRealTimers());

    it("shows nothing for absent, empty or malformed data", () => {
        for (const raw of [undefined, null, [], "x", [{}], [{ lastSeen: "nope" }]]) {
            const { container, unmount } = render(
                <I18nProvider>
                    <AgentPresenceChip fallback={raw} taskId={7} />
                </I18nProvider>
            );
            expect(container.querySelector("[data-agent-presence]")).toBeNull();
            unmount();
        }
    });

    it("drops entries past the 30 minute window and fades with age", () => {
        const parsed = parseAgentPresence([entry(1), entry(29), entry(31)]);
        const live = activeAgents(parsed, NOW);
        expect(live).toHaveLength(2);
        expect(presenceOpacity(live[0], NOW)).toBeGreaterThan(presenceOpacity(live[1], NOW));
        expect(presenceOpacity(live[1], NOW)).toBeGreaterThanOrEqual(0.4);
    });

    it("unknown app falls back to other, never a brand mark", () => {
        expect(parseAgentPresence([entry(1, { app: "Claude-evil" })])[0].app).toBe("other");
    });

    it("renders, then disappears by itself once the window passes (no request)", () => {
        const { container } = render(
            <I18nProvider>
                <AgentPresenceChip fallback={[entry(29)]} taskId={7} />
            </I18nProvider>
        );
        expect(container.querySelector("[data-agent-presence]")).not.toBeNull();
        act(() => {
            vi.advanceTimersByTime(2 * 60 * 1000);
        });
        expect(container.querySelector("[data-agent-presence]")).toBeNull();
        expect(screen.queryByRole("img")).toBeNull();
    });

    it("lists ask the batch route once for every row and show its answer", async () => {
        apiGet.mockResolvedValue({ data: batchAnswer });
        const { container } = render(
            <I18nProvider>
                <AgentPresenceChip taskId={7} />
                <AgentPresenceChip taskId={8} />
            </I18nProvider>
        );
        expect(container.querySelector("[data-agent-presence]")).toBeNull();
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });
        expect(apiGet).toHaveBeenCalledTimes(1);
        expect(apiGet).toHaveBeenCalledWith(
            "/task/agentPresence/",
            expect.objectContaining({ params: { team_id: "team-1", task_ids: "7,8" } })
        );
        expect(container.querySelectorAll("[data-agent-presence]")).toHaveLength(1);
    });

    it("an unreachable or old API leaves the chip empty, never an error", async () => {
        apiGet.mockRejectedValue(new Error("404"));
        const { container } = render(
            <I18nProvider>
                <AgentPresenceChip taskId={7} />
            </I18nProvider>
        );
        await act(async () => {
            await vi.advanceTimersByTimeAsync(300);
        });
        expect(container.querySelector("[data-agent-presence]")).toBeNull();
    });

    it("a tap keeps the explanation open until the next tap, here or elsewhere (MIP-4257)", () => {
        const { container } = render(
            <I18nProvider>
                <AgentPresenceChip fallback={[entry(2)]} taskId={7} />
            </I18nProvider>
        );
        const mark = container.querySelector("[data-agent-presence]") as HTMLElement;
        const tap = (el: Element) => {
            fireEvent.pointerDown(el);
            fireEvent.touchStart(el);
            fireEvent.touchEnd(el);
            fireEvent.click(el);
        };
        const pass = () => act(() => void vi.advanceTimersByTime(5000));

        tap(mark);
        pass();
        expect(mark.getAttribute("aria-expanded")).toBe("true");
        tap(mark);
        pass();
        expect(mark.getAttribute("aria-expanded")).toBe("false");
        tap(mark);
        tap(document.body);
        pass();
        expect(mark.getAttribute("aria-expanded")).toBe("false");
    });
});
