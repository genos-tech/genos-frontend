/**
 * The Genos page's search box does not take the focus on a phone: there a focused typing field
 * hides the bottom tab bar (`useKeyboardInset`), and no keyboard comes up from a focus the person
 * did not make (MIP-3558).
 */

import type { ComponentProps } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EMPTY_ASK_STATE } from "../features/agentQA/types";
import { SpotlightContent } from "../features/spotlight/SpotlightContent";

vi.mock("../services/searchApi", () => ({
    searchSpotlight: vi.fn(async () => ({ results: [] })),
}));

const props = (variant: "page" | "overlay"): ComponentProps<typeof SpotlightContent> => ({
    query: "",
    onQueryChange: vi.fn(),
    results: [],
    isLoading: false,
    error: null,
    filterServices: [],
    onToggleFilterService: vi.fn(),
    onSelect: vi.fn(),
    onPreview: vi.fn(),
    onAsk: vi.fn(),
    onApprove: vi.fn(),
    onReject: vi.fn(),
    onCancel: vi.fn(),
    onNewConversation: vi.fn(),
    ask: { ...EMPTY_ASK_STATE },
    turns: [],
    aiAnswersEnabled: true,
    historyMode: "closed",
    historySessions: [],
    historyDetail: null,
    historyIsLoading: false,
    openHistory: vi.fn(),
    viewHistorySession: vi.fn(),
    backToHistoryList: vi.fn(),
    closeHistory: vi.fn(),
    onOpenSettings: vi.fn(),
    onUndo: vi.fn(),
    historyLoadFailed: false,
    variant,
});

/** A phone: every "phone-width touch" query matches. A computer: none does. */
const device = (phone: boolean) => {
    window.matchMedia = ((q: string) => ({
        matches: phone && q.includes("pointer: coarse"),
        media: q,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
};

const open = (variant: "page" | "overlay") => {
    render(
        <CssVarsProvider>
            <SpotlightContent {...props(variant)} />
        </CssVarsProvider>
    );
    act(() => {
        vi.runOnlyPendingTimers();
    });
    return screen.getByRole("textbox");
};

describe("the search box when the Genos page opens", () => {
    const original = window.matchMedia;

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        window.matchMedia = original;
    });

    it("is not focused on a phone", () => {
        device(true);
        expect(open("page")).not.toHaveFocus();
    });

    it("is focused on a computer", () => {
        device(false);
        expect(open("page")).toHaveFocus();
    });

    it("is focused in the search overlay on a phone, which the person opens to type", () => {
        device(true);
        expect(open("overlay")).toHaveFocus();
    });
});
