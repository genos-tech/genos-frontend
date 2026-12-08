// MIP-3023: an archive row (`project.archived`, `channel.archived` and their "restored" pair) says
// which project or group chat it is about, for the reader who may see it.
//
// The log keeps ids and never a name: a project can be hidden and a chat private, and the team
// owner who reads the log is not always a member of either. So the app looks the name up in what
// THIS reader can already see. What it cannot find (deleted, hidden, a failed request) stays
// unnamed, as before.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render as rtlRender, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SecurityLogSection } from "../components/layout/SecurityLogSection";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const listTeamSecurityEvents = vi.fn();
vi.mock("../services/developerApi", async () => {
    const actual = await vi.importActual<typeof import("../services/developerApi")>(
        "../services/developerApi"
    );
    return {
        ...actual,
        listTeamSecurityEvents: (...a: unknown[]) => listTeamSecurityEvents(...a),
    };
});

const loadTeamProjects = vi.fn();
vi.mock("../features/tasks/services/loadTeamProjects", () => ({
    loadTeamProjects: (...a: unknown[]) => loadTeamProjects(...a),
}));

// The chat store the app keeps: archived chats stay in it, flagged. A chat the reader cannot see
// is not in it.
const store = vi.hoisted(() => ({
    channels: new Map<string, { id: string; title: string }>(),
    version: 0,
    listeners: new Set<() => void>(),
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        subscribe: (listener: () => void) => {
            store.listeners.add(listener);
            return () => store.listeners.delete(listener);
        },
        getSnapshot: () => ({ version: store.version, channels: store.channels }),
    },
}));

const render = (ui: React.ReactElement) => rtlRender(<CssVarsProvider>{ui}</CssVarsProvider>);

const row = (id: number, action: string, targetType: string, targetId: string, over = {}) => ({
    id,
    createdAt: "2026-12-08T01:00:00Z",
    action,
    actionLabel: action,
    actorId: "u1",
    actorLabel: "owner@example.com",
    targetType,
    targetId,
    targetLabel: "",
    source: "app",
    apiKeyId: null,
    ip: null,
    userAgent: "",
    metadata: {},
    ...over,
});
const project = (id: number, action = "project.archived", over = {}) =>
    row(id, action, "project", String(id), over);
const channel = (id: number, uuid: string, action = "channel.archived", over = {}) =>
    row(id, action, "channel", uuid, over);

const page = (...events: unknown[]) =>
    listTeamSecurityEvents.mockResolvedValueOnce({ events, nextBefore: null });
const listOf = (...projects: Array<[number, string]>) =>
    projects.map(([projectId, projectName]) => ({ projectId, projectName, archived: true }));

const eventText = (n = 0) => screen.getAllByTestId("security-event")[n].textContent ?? "";

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("userId", "u1");
    store.channels = new Map();
    store.version = 0;
    store.listeners.clear();
});

describe("an archived or restored project", () => {
    it("is named from the reader's own project list, asked for with the archived ones", async () => {
        page(project(3));
        loadTeamProjects.mockResolvedValue(listOf([3, "Roadmap"]));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText()).toContain("Project archived — Roadmap"));
        expect(loadTeamProjects).toHaveBeenCalledTimes(1);
        expect(loadTeamProjects).toHaveBeenCalledWith({ teamId: "t1", userId: "u1" }, "tok", {
            includeArchived: true,
        });
    });

    it("names a restored project too (it is in the active list again)", async () => {
        page(project(3, "project.restored"));
        loadTeamProjects.mockResolvedValue([
            { projectId: 3, projectName: "Roadmap", archived: false },
        ]);
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText()).toContain("Project unarchived — Roadmap"));
    });

    it("stays unnamed when the reader cannot see the project", async () => {
        page(project(3));
        // The list holds only what this reader may see: a hidden or deleted project is not in it.
        loadTeamProjects.mockResolvedValue(listOf([7, "Somebody else's"]));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Project archived/);
        await waitFor(() => expect(loadTeamProjects).toHaveBeenCalled());
        expect(eventText()).not.toContain("—");
        expect(eventText()).not.toContain("Somebody else's");
    });

    it.each([
        ["no answer", undefined],
        ["something that is not a list", { detail: "nope" }],
    ])("stays unnamed, and the log still shows, after %s", async (_, answer) => {
        page(project(3));
        loadTeamProjects.mockResolvedValue(answer);
        render(<SecurityLogSection teamId="t1" />);

        expect(await screen.findByText(/Project archived/)).toBeInTheDocument();
        await waitFor(() => expect(loadTeamProjects).toHaveBeenCalled());
        expect(eventText()).not.toContain("—");
    });

    it("never asks when the log has no project row", async () => {
        page(row(1, "member.added", "user", "u2", { targetLabel: "new@example.com" }));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Member added/);
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });

    it("asks once for many rows", async () => {
        page(project(3), project(4, "project.restored"), project(3, "project.restored"));
        loadTeamProjects.mockResolvedValue(listOf([3, "Roadmap"], [4, "Billing"]));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(screen.getAllByText(/Roadmap/)).toHaveLength(2));
        expect(screen.getByText(/Billing/)).toBeInTheDocument();
        expect(loadTeamProjects).toHaveBeenCalledTimes(1);
    });

    it("keeps asking for nothing while the set of projects in the log is the same", async () => {
        page(project(3), project(4));
        loadTeamProjects.mockResolvedValue(listOf([3, "Roadmap"]));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText(0)).toContain("Roadmap"));
        // The one it does not hold (4) stays unnamed, and that is no reason to ask again.
        await act(async () => {});
        expect(eventText(1)).not.toContain("—");
        expect(loadTeamProjects).toHaveBeenCalledTimes(1);
    });

    it("asks again, and names the new row, when a later page brings another project", async () => {
        listTeamSecurityEvents.mockResolvedValueOnce({ events: [project(3)], nextBefore: 5 });
        listTeamSecurityEvents.mockResolvedValueOnce({ events: [project(4)], nextBefore: null });
        loadTeamProjects.mockResolvedValueOnce(listOf([3, "Roadmap"]));
        loadTeamProjects.mockResolvedValueOnce(listOf([3, "Roadmap"], [4, "Billing"]));
        render(<SecurityLogSection teamId="t1" />);
        await waitFor(() => expect(eventText(0)).toContain("Roadmap"));

        await userEvent.click(await screen.findByRole("button", { name: /Load more/i }));

        await waitFor(() => expect(screen.getByText(/Billing/)).toBeInTheDocument());
        expect(loadTeamProjects).toHaveBeenCalledTimes(2);
    });

    it("keeps a name the row already carries, and asks nothing for it", async () => {
        page(project(3, "project.archived", { targetLabel: "Named by the server" }));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText()).toContain("Named by the server"));
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });

    it.each([
        ["an id that is not a number", "abc"],
        ["an empty id", ""],
        ["an id with a fraction", "3.5"],
    ])("ignores a row with %s", async (_, targetId) => {
        page(row(1, "project.archived", "project", targetId));
        loadTeamProjects.mockResolvedValue(listOf([3, "Roadmap"]));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Project archived/);
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });

    it("writes the name as text, never as markup", async () => {
        page(project(3));
        loadTeamProjects.mockResolvedValue(listOf([3, "<b>Roadmap</b>"]));
        const { container } = render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText()).toContain("<b>Roadmap</b>"));
        expect(container.querySelector("b")).toBeNull();
    });

    it("asks nothing without a signed-in user id", async () => {
        localStorage.removeItem("userId");
        page(project(3));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Project archived/);
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });
});

describe("an archived or restored group chat", () => {
    const UUID = "5b0d7a4e-1c1d-4a52-9d57-1f3b0c1e9a10";

    it("is named from the chat store the app already keeps, with no request", async () => {
        store.channels = new Map([[UUID, { id: UUID, title: "Launch crew" }]]);
        page(channel(1, UUID), channel(2, UUID, "channel.restored"));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText(0)).toContain("Group chat archived — Launch crew"));
        expect(eventText(1)).toContain("Group chat unarchived — Launch crew");
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });

    it("stays unnamed for a chat the reader cannot see (it is not in their store)", async () => {
        store.channels = new Map([
            ["another-chat", { id: "another-chat", title: "Not this one" }],
        ]);
        page(channel(1, UUID));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Group chat archived/);
        expect(eventText()).not.toContain("—");
        expect(eventText()).not.toContain("Not this one");
    });

    it("stays unnamed for a chat with no title", async () => {
        store.channels = new Map([[UUID, { id: UUID, title: "" }]]);
        page(channel(1, UUID));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Group chat archived/);
        expect(eventText()).not.toContain("—");
    });

    it("picks the name up when the chat store fills in after the log", async () => {
        page(channel(1, UUID));
        render(<SecurityLogSection teamId="t1" />);
        await screen.findByText(/Group chat archived/);
        expect(eventText()).not.toContain("—");

        await act(async () => {
            store.channels = new Map([[UUID, { id: UUID, title: "Launch crew" }]]);
            store.version += 1;
            store.listeners.forEach((l) => l());
        });
        expect(eventText()).toContain("Group chat archived — Launch crew");
    });

    it("keeps a name the row already carries", async () => {
        store.channels = new Map([[UUID, { id: UUID, title: "From the store" }]]);
        page(channel(1, UUID, "channel.archived", { targetLabel: "From the server" }));
        render(<SecurityLogSection teamId="t1" />);

        await waitFor(() => expect(eventText()).toContain("From the server"));
        expect(eventText()).not.toContain("From the store");
    });
});

describe("every other row is as it was", () => {
    it("is not given a name by a project or chat that happens to share its id", async () => {
        store.channels = new Map([["u2", { id: "u2", title: "Same id as a user" }]]);
        page(
            row(1, "member.added", "user", "u2"),
            row(2, "role.changed", "project", "3"),
            row(3, "channel.deleted", "channel", "u2")
        );
        loadTeamProjects.mockResolvedValue(listOf([3, "Roadmap"]));
        render(<SecurityLogSection teamId="t1" />);

        await screen.findByText(/Member added/);
        for (let i = 0; i < 3; i++) expect(eventText(i)).not.toContain("—");
        expect(loadTeamProjects).not.toHaveBeenCalled();
    });
});
