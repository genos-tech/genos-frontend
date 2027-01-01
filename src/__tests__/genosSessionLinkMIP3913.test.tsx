/**
 * MIP-3913: `/workspace/genos?session=<id>` opens that conversation. The phone app links here when a
 * change waits for a yes, so the approval card has to be on the page without a search in the list.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GenosHome } from "../features/genos/GenosHome";
import { useSpotlight } from "../features/spotlight/useSpotlight";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../services/searchApi", () => ({
    searchSpotlight: vi.fn(async () => ({ results: [] })),
}));
vi.mock("../hooks/common/spotlightPreferencesState", () => ({
    useSpotlightPreferences: () => ({ aiAnswers: true, webSearch: true }),
}));
let isMobile = false;
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => isMobile }));

Element.prototype.scrollTo = () => {};

const asked: string[] = [];
let found = true;
const ID = "0b0b0b0b-1111-4222-8333-444455556666";
const detail = {
    session_id: ID,
    created_at: "2026-12-25T09:00:00Z",
    last_active_at: "2026-12-25T10:00:00Z",
    turns: [
        {
            run_id: "run-1",
            query: "Make a task for the ticket screen",
            answer: "I will make this task.",
            status: "done",
            error: null,
            started_at: "2026-12-25T10:00:00Z",
            sources: [],
        },
    ],
};

beforeEach(() => {
    asked.length = 0;
    found = true;
    isMobile = false;
    localStorage.clear();
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
            if (!url.includes(`/agent/sessions/${ID}/`)) {
                return { ok: true, status: 200, json: async () => ({ sessions: [] }) };
            }
            asked.push(url);
            return { ok: found, status: found ? 200 : 404, json: async () => detail };
        })
    );
});
afterEach(() => vi.unstubAllGlobals());

const Address = () => {
    const { pathname, search } = useLocation();
    return <output data-testid="address">{pathname + search}</output>;
};
const Page = ({ token }: { token: string | null }) => {
    const spotlight = useSpotlight({ accessToken: token, teamId: "team-1", isPageActive: true });
    return (
        <GenosHome
            accessToken={token}
            spotlight={spotlight}
            teamId="team-1"
            onOpenSettings={vi.fn()}
            onPreview={vi.fn()}
            onSelect={vi.fn()}
        />
    );
};
const page = (address: string, token: string | null = "tok") => (
    <CssVarsProvider>
        <MemoryRouter initialEntries={[address]}>
            <Page token={token} />
            <Address />
        </MemoryRouter>
    </CssVarsProvider>
);

it("opens the conversation once and takes it out of the address", async () => {
    render(page(`/workspace/genos?session=${ID}&lang=en`));
    expect(await screen.findByText("I will make this task.")).toBeInTheDocument();
    expect(asked).toHaveLength(1);
    expect(screen.getByTestId("address")).toHaveTextContent(/^\/workspace\/genos\?lang=en$/);
});

it("waits until it is known who is signed in", async () => {
    const address = `/workspace/genos?session=${ID}`;
    const { rerender } = render(page(address, null));
    await act(async () => {});
    expect(asked).toHaveLength(0);
    rerender(page(address));
    expect(await screen.findByText("I will make this task.")).toBeInTheDocument();
});

it("asks for nothing without a link", async () => {
    render(page("/workspace/genos"));
    await act(async () => {});
    expect(asked).toHaveLength(0);
});

it("on a phone, a conversation that cannot be opened is said, not kept in a closed drawer", async () => {
    found = false;
    isMobile = true;
    render(page(`/workspace/genos?session=${ID}`));
    await waitFor(() =>
        expect(screen.getByText(en.genos.sidebar.resumeFailed)).toBeInTheDocument()
    );
});
