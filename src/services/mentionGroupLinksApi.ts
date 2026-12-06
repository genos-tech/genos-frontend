import { authApi } from "./api";

// The group-link endpoints (genos-api, MIP-2939). While the switch is off for the team every one
// answers 404, which these helpers report as `null` / `false` like any other failure; the UI never
// calls them unless the group payload carried the new fields (`groupLinksOn`).

// Each call shows its own failure, so the global error toast stays out of it.
const QUIET = { suppressErrorToast: true } as const;

export type LinkTargetType = "project" | "channel" | "personal_note" | "team_folder";

export interface GroupLink {
    linkId: number;
    groupId: number;
    groupName: string | null;
    targetType: LinkTargetType;
    targetId: string;
    role: string;
    createdBy: string | null;
    tsCreatedAt: string | null;
    /** Only on a group's own list: the place's name for a viewer who can see it. */
    placeName?: string;
    /** A place the viewer cannot see: no name or id comes with it. */
    hidden?: boolean;
}

export interface PlaceLinkMember {
    userId: string;
    via: { groupId: number; groupName: string }[];
    alsoByHand: boolean;
}

export interface LinkPreview {
    eligible: number;
    alreadyIn: number;
    sample: string[];
}

/** A refusal carries the server's own sentence, which the dialog shows. */
export type LinkResult<T> = { ok: true; data: T } | { ok: false; error: string };

const errorOf = (e: unknown): string => {
    const data = (e as { response?: { data?: { error?: unknown } } })?.response?.data;
    return typeof data?.error === "string" ? data.error : "";
};

export const previewGroupLink = async (
    accessToken: string,
    payload: { group_id: number; target_type: LinkTargetType; target_id: string }
): Promise<LinkPreview | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.post(`/mention-group/preview/`, payload, QUIET);
        return res.data as LinkPreview;
    } catch {
        return null;
    }
};

export const createGroupLink = async (
    accessToken: string,
    payload: {
        group_id: number;
        target_type: LinkTargetType;
        target_id: string;
        role?: string;
    }
): Promise<LinkResult<{ link: GroupLink; added: number; alreadyIn: number }>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, error: "" };
    try {
        const res = await api.post(`/mention-group/links/`, payload, QUIET);
        return { ok: true, data: res.data };
    } catch (e) {
        return { ok: false, error: errorOf(e) };
    }
};

export const removeGroupLink = async (
    accessToken: string,
    payload: { link_id: number; keep_people: boolean }
): Promise<LinkResult<{ removed: number }>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, error: "" };
    try {
        const res = await api.delete(`/mention-group/links/`, { data: payload, ...QUIET });
        return { ok: true, data: res.data };
    } catch (e) {
        return { ok: false, error: errorOf(e) };
    }
};

export const listPlaceLinks = async (
    accessToken: string,
    params: { team_id: string; target_type: LinkTargetType; target_id: string }
): Promise<{ links: GroupLink[]; members: PlaceLinkMember[] } | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.get(`/mention-group/links/`, { params, ...QUIET });
        return { links: res.data?.links ?? [], members: res.data?.members ?? [] };
    } catch {
        return null;
    }
};

export const listGroupLinks = async (
    accessToken: string,
    groupId: number
): Promise<GroupLink[] | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.get(`/mention-group/links/`, {
            params: { group_id: groupId },
            ...QUIET,
        });
        return res.data?.links ?? [];
    } catch {
        return null;
    }
};

export const setMentionGroupRole = async (
    accessToken: string,
    payload: { group_id: number; user_id: string; role: "owner" | "manager" | null }
): Promise<LinkResult<unknown>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, error: "" };
    try {
        const res = await api.post(`/mention-group/roles/`, payload, QUIET);
        return { ok: true, data: res.data };
    } catch (e) {
        return { ok: false, error: errorOf(e) };
    }
};
