/**
 * Settings > Security > Allowed words (MIP-3863): a team's owner and editors allow a word the
 * filter stops, and take it back. Nobody else sees the list or asks the server for it.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AllowedWordsSection } from "../features/safety/AllowedWordsSection";
import { allowedWordsTeam } from "../features/safety/allowedWordsTeam";
import type { Team, UserProps } from "../types/admin";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

const URL = "*/api/v3/teams/t-1/allowed-words/";
const row = (id: number, word: string) => ({ id, word, addedAt: "2026-12-25T00:00:00Z" });

let requests: string[] = [];
let words = [row(2, "zebra"), row(1, "apple")];

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());

beforeEach(() => {
    requests = [];
    words = [row(2, "zebra"), row(1, "apple")];
    server.use(
        http.get(URL, () => {
            requests.push("GET");
            return HttpResponse.json({ words });
        }),
        http.post(URL, async ({ request }) => {
            const { word } = (await request.json()) as { word: string };
            requests.push(`POST ${word}`);
            return HttpResponse.json({ word: row(3, word.toLowerCase()) }, { status: 201 });
        }),
        http.delete("*/api/v3/teams/t-1/allowed-words/:id/", ({ params }) => {
            requests.push(`DELETE ${params.id}`);
            return new HttpResponse(null, { status: 204 });
        })
    );
    setSafetySwitch(true);
});

afterEach(() => {
    cleanup();
    server.resetHandlers();
});

const renderSection = (teamId = "t-1") =>
    render(
        <CssVarsProvider>
            <AllowedWordsSection teamId={teamId} />
        </CssVarsProvider>
    );

const chips = () => screen.queryAllByRole("listitem").map((li) => li.textContent);
const field = () => screen.getByRole("textbox", { name: "Word or phrase" }) as HTMLInputElement;
const allow = () => screen.getByRole("button", { name: "Allow" });
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 20)));

describe("the list", () => {
    it("shows the words in order, adds one and marks it", async () => {
        renderSection();
        await screen.findByText("apple");
        expect(chips()).toEqual(["apple", "zebra"]);
        expect(allow()).toHaveProperty("disabled", true);

        fireEvent.change(field(), { target: { value: "  Mango " } });
        fireEvent.click(allow());
        await screen.findByText("mango");
        expect(requests).toEqual(["GET", "POST Mango"]);
        expect(chips()).toEqual(["apple", "mango", "zebra"]);
        expect(screen.getByText("mango").closest("[data-marked]")).toBeTruthy();
        expect(field().value).toBe("");
        expect(document.activeElement).toBe(field());
    });

    it("takes a word back, and keeps the keyboard in the section", async () => {
        renderSection();
        await screen.findByText("apple");
        fireEvent.click(screen.getByRole("button", { name: "Remove apple" }));
        await waitFor(() => expect(chips()).toEqual(["zebra"]));
        expect(requests).toEqual(["GET", "DELETE 1"]);
        expect(document.activeElement?.textContent).toBe("Allowed words");
    });

    it("says when there is none", async () => {
        words = [];
        renderSection();
        expect(await screen.findByText("No allowed words yet.")).toBeTruthy();
    });

    it("keeps the typed word and says so when it was not added", async () => {
        renderSection();
        await screen.findByText("apple");
        server.use(
            http.post(URL, () =>
                HttpResponse.json({ error: "x", code: "word_limit" }, { status: 409 })
            )
        );
        fireEvent.change(field(), { target: { value: "mango" } });
        fireEvent.click(allow());
        expect((await screen.findByRole("alert")).textContent).toContain("The list is full.");
        expect(field().value).toBe("mango");
    });

    it("keeps a word that could not be removed, and drops one that was already gone", async () => {
        renderSection();
        await screen.findByText("apple");
        server.use(
            http.delete(
                "*/api/v3/teams/t-1/allowed-words/:id/",
                ({ params }) => new HttpResponse(null, { status: params.id === "1" ? 500 : 404 })
            )
        );
        fireEvent.click(screen.getByRole("button", { name: "Remove apple" }));
        expect((await screen.findByRole("alert")).textContent).toContain("is still allowed");
        expect(chips()).toEqual(["apple", "zebra"]);
        fireEvent.click(screen.getByRole("button", { name: "Remove zebra" }));
        await waitFor(() => expect(chips()).toEqual(["apple"]));
    });

    it("is tried again when it did not load", async () => {
        server.use(http.get(URL, () => new HttpResponse(null, { status: 500 }), { once: true }));
        renderSection();
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("The allowed words didn't load.");
        fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("apple")).toBeTruthy();
    });
});

describe("who sees it", () => {
    it("shows nothing when the server says the reader may not", async () => {
        server.use(
            http.get(URL, () =>
                HttpResponse.json({ error: "x", code: "managers_only" }, { status: 403 })
            )
        );
        const { container } = renderSection();
        await settle();
        expect(container.querySelector("[data-testid=allowed-words]")).toBeNull();
    });

    it.each([
        ["without a team to manage", true, ""],
        ["while the switch is off", false, "t-1"],
    ])("shows and asks nothing %s", async (_name, on, teamId) => {
        setSafetySwitch(on);
        const { container } = renderSection(teamId);
        await settle();
        expect(container.querySelector("[data-testid=allowed-words]")).toBeNull();
        expect(requests).toEqual([]);
    });

    const team = { teamId: "t-1", teamOwnerId: "owner" } as Team;
    const members = [
        { userId: "ed", memberRole: "editor" },
        { userId: "vi", memberRole: "viewer" },
    ] as UserProps[];

    it.each([
        ["the owner", "owner", team, "t-1"],
        ["an editor", "ed", team, "t-1"],
        ["a member", "vi", team, ""],
        ["a guest", "owner", { ...team, isGuest: true }, ""],
        ["another team still loaded", "owner", { ...team, teamId: "t-2" }, ""],
        ["nobody yet", undefined, team, ""],
    ])("gives %s the right team", (_name, userId, currentTeam, expected) => {
        expect(allowedWordsTeam("t-1", userId, currentTeam, members)).toBe(expected);
    });
});
