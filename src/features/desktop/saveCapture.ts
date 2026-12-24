/**
 * Saves one quick capture from the Genos desktop app with this page's own session: the app hands
 * over the words and never holds a token (MIP-3501).
 */
import type { PartialBlock } from "@blocknote/core";
import axios from "axios";

import { ANALYTICS_EVENTS } from "../../services/analytics";
import { authApi } from "../../services/api";
import { trackProductEvent } from "../../services/productEvents";
import { refreshSession } from "../../services/refreshSession";
import { getLocalCurrentDate } from "../../utils/dateUtils";
import { emitNoteChanged } from "../agentQA/noteWriteTools";

export interface CaptureRequest {
    kind: string;
    text: string;
}

export type CaptureAnswer =
    | { ok: true }
    | { ok: false; reason: "signed-out" | "offline" | "limit" | "failed" };

export interface CaptureSession {
    accessToken: string | null;
    teamId: string;
    userId: string;
}

/** A longer first line is cut for the title, and then kept whole in the body. */
export const CAPTURE_TITLE_LENGTH = 200;

const paragraph = (text: string): PartialBlock => ({
    type: "paragraph",
    props: { textColor: "default", textAlignment: "left", backgroundColor: "default" },
    content: text ? [{ type: "text", text, styles: {} }] : [],
    children: [],
});

/** The first line is the title; the lines under it are the body. */
export const splitCapture = (text: string): { title: string; body: PartialBlock[] | null } => {
    const lines = text.trim().split(/\r?\n/);
    const first = lines[0]!.trim();
    const cut = first.length > CAPTURE_TITLE_LENGTH;
    const rest = cut ? lines : lines.slice(1);
    return {
        title: cut ? `${first.slice(0, CAPTURE_TITLE_LENGTH - 1)}…` : first,
        body: rest.length ? rest.map(paragraph) : null,
    };
};

const post = async (session: CaptureSession, accessToken: string, request: CaptureRequest) => {
    const api = authApi(accessToken);
    if (!api) throw new Error("No access token.");
    const { title, body } = splitCapture(request.text);
    // The desktop window says what happened, so this page raises no toast of its own.
    const quiet = { suppressErrorToast: true };
    if (request.kind === "todo") {
        await api.post(
            "/todo/items/",
            {
                team_id: session.teamId,
                local_date: getLocalCurrentDate(),
                title,
                notes: body,
                category_id: null,
                parent_item_id: null,
                sort_order: 0,
            },
            quiet
        );
        return;
    }
    const res = await api.post(
        "/note/personal/",
        {
            team_id: session.teamId,
            user_id: session.userId,
            parent_note_id: null,
            folder_id: null,
            title,
            body: body ?? [paragraph("")],
        },
        quiet
    );
    trackProductEvent(ANALYTICS_EVENTS.NOTE_CREATED);
    // The notes sidebar re-reads on this.
    const noteId = res.data?.noteId ?? res.data?.note_id;
    if (typeof noteId === "number") {
        emitNoteChanged("create_note", { note_id: noteId, note_type: "personal", title });
    }
};

const failure = (error: unknown): CaptureAnswer => {
    if (axios.isAxiosError(error)) {
        if (!error.response) return { ok: false, reason: "offline" };
        const { status, data } = error.response;
        if (status === 401) return { ok: false, reason: "signed-out" };
        if ((status === 429 || status === 413) && data?.limit_reached) {
            return { ok: false, reason: "limit" };
        }
    }
    return { ok: false, reason: "failed" };
};

export const saveCapture = async (
    session: CaptureSession,
    request: CaptureRequest
): Promise<CaptureAnswer> => {
    const { accessToken, teamId, userId } = session;
    if (!accessToken || !teamId || !userId) return { ok: false, reason: "signed-out" };
    if (!["todo", "note"].includes(request.kind) || !request.text.trim()) {
        return { ok: false, reason: "failed" };
    }
    if (navigator.onLine === false) return { ok: false, reason: "offline" };
    try {
        await post(session, accessToken, request);
        return { ok: true };
    } catch (error) {
        if (!axios.isAxiosError(error) || error.response?.status !== 401) return failure(error);
        // The token ran out, for example after the computer slept. Refused requests saved
        // nothing, so once more with a new one.
        const refreshed = await refreshSession();
        if (refreshed.kind !== "ok") {
            return {
                ok: false,
                reason: refreshed.kind === "transient" ? "offline" : "signed-out",
            };
        }
        try {
            await post(session, refreshed.access, request);
            return { ok: true };
        } catch (again) {
            return failure(again);
        }
    }
};
