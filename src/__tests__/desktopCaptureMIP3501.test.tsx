/**
 * Quick capture from the Genos desktop app (MIP-3501): the app hands the words to this page and
 * the page saves them with its own session. A browser has no `window.genosDesktop`.
 */
import { render } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DesktopCaptureBridge } from "../features/desktop/DesktopCaptureBridge";
import {
    CAPTURE_TITLE_LENGTH,
    CaptureRequest,
    saveCapture,
    splitCapture,
} from "../features/desktop/saveCapture";

const post = vi.fn();
vi.mock("../services/api", () => ({
    authApi: (token: string) => ({ post: post.bind(null, token) }),
}));
const refreshSession = vi.fn();
vi.mock("../services/refreshSession", () => ({ refreshSession: () => refreshSession() }));
vi.mock("../utils/dateUtils", () => ({ getLocalCurrentDate: () => "2026-12-23" }));

const session = { accessToken: "access", teamId: "team-1", userId: "user-1" };

const refusal = (status: number, data: unknown = {}) =>
    new AxiosError("refused", "ERR", undefined, undefined, {
        status,
        data,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
    });

beforeEach(() => {
    post.mockReset().mockResolvedValue({ data: {} });
    refreshSession.mockReset();
});

afterEach(() => {
    delete window.genosDesktop;
    vi.restoreAllMocks();
});

describe("splitCapture", () => {
    it("takes the first line as the title and the rest as paragraphs", () => {
        const { title, body } = splitCapture("  Plan the launch \nfirst\n\nsecond  ");
        expect(title).toBe("Plan the launch");
        expect(body?.map((block) => block.content)).toEqual([
            [{ type: "text", text: "first", styles: {} }],
            [],
            [{ type: "text", text: "second", styles: {} }],
        ]);
    });

    it("has no body for one short line", () => {
        expect(splitCapture("Call Sam")).toEqual({ title: "Call Sam", body: null });
    });

    it("cuts a long first line and keeps it whole in the body", () => {
        const long = "a".repeat(CAPTURE_TITLE_LENGTH + 50);
        const { title, body } = splitCapture(long);
        expect(title).toHaveLength(CAPTURE_TITLE_LENGTH);
        expect(title.endsWith("…")).toBe(true);
        expect(body?.[0]?.content).toEqual([{ type: "text", text: long, styles: {} }]);
    });
});

describe("saveCapture", () => {
    it("saves a to-do on today's date in the open team", async () => {
        await expect(saveCapture(session, { kind: "todo", text: "Call Sam" })).resolves.toEqual({
            ok: true,
        });
        expect(post).toHaveBeenCalledWith(
            "access",
            "/todo/items/",
            expect.objectContaining({
                team_id: "team-1",
                local_date: "2026-12-23",
                title: "Call Sam",
                notes: null,
            }),
            { suppressErrorToast: true }
        );
    });

    it("saves a note to My Notes and tells the sidebar", async () => {
        post.mockResolvedValue({ data: { noteId: 7 } });
        const changed = vi.fn();
        window.addEventListener("noteChanged", changed);
        await expect(saveCapture(session, { kind: "note", text: "Idea" })).resolves.toEqual({
            ok: true,
        });
        window.removeEventListener("noteChanged", changed);
        expect(post.mock.calls[0]![1]).toBe("/note/personal/");
        expect(post.mock.calls[0]![2]).toMatchObject({
            team_id: "team-1",
            user_id: "user-1",
            parent_note_id: null,
            folder_id: null,
            title: "Idea",
        });
        expect(post.mock.calls[0]![2].body).toHaveLength(1);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["not signed in", { ...session, accessToken: null }, "todo", "x", "signed-out"],
        ["no team yet", { ...session, teamId: "" }, "todo", "x", "signed-out"],
        ["an unknown kind", session, "file", "x", "failed"],
        ["nothing typed", session, "todo", "  ", "failed"],
    ])("sends nothing when %s", async (_name, who, kind, text, reason) => {
        await expect(saveCapture(who, { kind, text })).resolves.toEqual({ ok: false, reason });
        expect(post).not.toHaveBeenCalled();
    });

    it("says it is offline without sending", async () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        await expect(saveCapture(session, { kind: "todo", text: "x" })).resolves.toEqual({
            ok: false,
            reason: "offline",
        });
        expect(post).not.toHaveBeenCalled();
    });

    it.each([
        [refusal(500), "failed"],
        [refusal(400), "failed"],
        [refusal(429, { limit_reached: true }), "limit"],
        [refusal(429), "failed"],
        [new AxiosError("no answer"), "offline"],
        [new Error("odd"), "failed"],
    ])("reports a failure (%#)", async (error, reason) => {
        post.mockRejectedValue(error);
        await expect(saveCapture(session, { kind: "todo", text: "x" })).resolves.toEqual({
            ok: false,
            reason,
        });
        expect(post).toHaveBeenCalledTimes(1);
    });

    it("refreshes a token that ran out and saves once", async () => {
        post.mockRejectedValueOnce(refusal(401));
        refreshSession.mockResolvedValue({ kind: "ok", access: "new-access" });
        await expect(saveCapture(session, { kind: "todo", text: "x" })).resolves.toEqual({
            ok: true,
        });
        expect(post).toHaveBeenCalledTimes(2);
        expect(post.mock.calls[1]![0]).toBe("new-access");
    });

    it("says signed out when the session is over", async () => {
        post.mockRejectedValue(refusal(401));
        refreshSession.mockResolvedValue({ kind: "unauthenticated" });
        await expect(saveCapture(session, { kind: "todo", text: "x" })).resolves.toEqual({
            ok: false,
            reason: "signed-out",
        });
        expect(post).toHaveBeenCalledTimes(1);
    });
});

describe("DesktopCaptureBridge", () => {
    const bridge = () => {
        const stop = vi.fn();
        const onCapture = vi.fn((_handler: (request: CaptureRequest) => Promise<unknown>) => stop);
        window.genosDesktop = { onCapture };
        return { onCapture, stop };
    };

    it("renders nothing and does nothing in a browser", () => {
        const { container } = render(<DesktopCaptureBridge {...session} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("takes captures while signed in, with the newest token", async () => {
        const { onCapture, stop } = bridge();
        const view = render(<DesktopCaptureBridge {...session} />);
        view.rerender(<DesktopCaptureBridge {...session} accessToken="newer" />);
        expect(onCapture).toHaveBeenCalledTimes(1);

        await onCapture.mock.calls[0]![0]({ kind: "todo", text: "x" });
        expect(post.mock.calls[0]![0]).toBe("newer");

        view.rerender(<DesktopCaptureBridge {...session} accessToken={null} />);
        expect(stop).toHaveBeenCalledTimes(1);
    });

    it("says nothing to the app while signed out", () => {
        const { onCapture } = bridge();
        render(<DesktopCaptureBridge {...session} accessToken={null} />);
        expect(onCapture).not.toHaveBeenCalled();
    });
});
