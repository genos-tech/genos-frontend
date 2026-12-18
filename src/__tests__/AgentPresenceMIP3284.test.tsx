// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AgentPresenceChip } from "../features/tasks/components/AgentPresenceChip";
import {
    activeAgents,
    parseAgentPresence,
    presenceOpacity,
} from "../features/tasks/utils/agentPresence";
import { I18nProvider } from "../i18n";

const NOW = Date.parse("2026-12-18T10:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
// Shape planned in MIP-3283 (typed fixture; replace with the captured real answer).
const entry = (min: number, extra: Record<string, unknown> = {}) => ({
    app: "claude",
    userName: "Demo Member",
    lastSeen: ago(min),
    lastOp: "update_task",
    isYou: true,
    ...extra,
});

describe("agent presence (MIP-3284)", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });
    afterEach(() => vi.useRealTimers());

    it("shows nothing for absent, empty or malformed data", () => {
        for (const raw of [undefined, null, [], "x", [{}], [{ lastSeen: "nope" }]]) {
            const { container, unmount } = render(
                <I18nProvider>
                    <AgentPresenceChip agents={raw} />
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
                <AgentPresenceChip agents={[entry(29)]} />
            </I18nProvider>
        );
        expect(container.querySelector("[data-agent-presence]")).not.toBeNull();
        act(() => {
            vi.advanceTimersByTime(2 * 60 * 1000);
        });
        expect(container.querySelector("[data-agent-presence]")).toBeNull();
        expect(screen.queryByRole("img")).toBeNull();
    });
});
