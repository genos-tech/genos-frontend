/** The tasks and notes on a call (MIP-3966). Ids only, both ways. */
import { authApi } from "../../../services/api";
import { v3ApiBaseURL } from "../../../services/v3Api";
import { huddleSession } from "../liveHuddles";

export type SharedThing =
    | { kind: "task"; id: number; projectId: number }
    | { kind: "note"; id: number; noteType: 1 | 2 | 3 };

export type SharedItem = SharedThing & { sharedBy: string };

export const sameThing = (a: SharedThing, b: SharedThing): boolean =>
    a.kind === b.kind &&
    a.id === b.id &&
    (a.kind !== "note" || b.kind !== "note" || a.noteType === b.noteType);

export const thingKey = (thing: SharedThing): string =>
    thing.kind === "task" ? `task:${thing.id}` : `note:${thing.noteType}:${thing.id}`;

const request = async (
    method: "get" | "post" | "delete",
    huddleId: string,
    data?: SharedThing
): Promise<SharedItem[]> => {
    const api = authApi(huddleSession()?.accessToken ?? null);
    if (!api) throw new Error("Unauthorized");
    const answer = await api.request<{ items?: SharedItem[] }>({
        method,
        url: `${v3ApiBaseURL()}/api/v3/huddles/${huddleId}/together/`,
        data,
        suppressErrorToast: true,
    });
    return answer.data.items ?? [];
};

export const fetchShared = (huddleId: string) => request("get", huddleId);
export const putOnCall = (huddleId: string, thing: SharedThing) =>
    request("post", huddleId, thing);
export const takeOffCall = (huddleId: string, thing: SharedThing) =>
    request("delete", huddleId, thing);
