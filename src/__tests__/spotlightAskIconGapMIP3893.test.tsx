/**
 * The Ask button shows a gap between its icon and its word from the `sm` breakpoint up, and is
 * the bare icon on a phone (MIP-3893). `marginRight` is what the RTL cache mirrors.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { cssWithMediaOf } from "./utils/cssOf";

import { EMPTY_ASK_STATE } from "../features/agentQA/types";
import { SpotlightContent } from "../features/spotlight/SpotlightContent";

vi.mock("../services/searchApi", () => ({
    searchSpotlight: vi.fn(async () => ({ results: [] })),
}));

const noop = vi.fn();

describe("the Ask button's icon (MIP-3893)", () => {
    it("keeps the button's gap before its word, and none when the word is hidden", () => {
        render(
            <CssVarsProvider>
                <SpotlightContent
                    ask={{ ...EMPTY_ASK_STATE }}
                    backToHistoryList={noop}
                    closeHistory={noop}
                    error={null}
                    filterServices={[]}
                    historyDetail={null}
                    historyIsLoading={false}
                    historyLoadFailed={false}
                    historyMode="closed"
                    historySessions={[]}
                    isLoading={false}
                    openHistory={noop}
                    query=""
                    results={[]}
                    turns={[]}
                    variant="page"
                    viewHistorySession={noop}
                    aiAnswersEnabled
                    onApprove={noop}
                    onAsk={noop}
                    onCancel={noop}
                    onNewConversation={noop}
                    onOpenSettings={noop}
                    onPreview={noop}
                    onQueryChange={noop}
                    onReject={noop}
                    onSelect={noop}
                    onToggleFilterService={noop}
                    onUndo={noop}
                />
            </CssVarsProvider>
        );
        const css = cssWithMediaOf(screen.getByRole("button", { name: /^Ask$/ }));
        const icon = css.split("\n").filter((l) => l.includes("MuiButton-startDecorator"));
        const from = (width: string) => icon.filter((l) => l.includes(`(min-width:${width})`));
        expect(from("0px").join()).toMatch(/margin(-right)?: 0/);
        expect(from("600px").join()).toContain("margin-right: var(--Button-gap)");
    });
});
