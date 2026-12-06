import { authApi } from "./api";

// Wire-shape mirroring `_serialize_group` in the Django view.
// `memberUserIds` is included on list responses so the picker can show a
// member-count badge without a follow-up round trip.
export interface MentionGroup {
    groupId: number;
    groupName: string;
    description: string;
    memberCount: number;
    memberUserIds: string[];
    createdBy: string | null;
    tsCreatedAt: string | null;
    tsUpdatedAt: string | null;
    /** Present ONLY while the server has group links on for the team (MIP-2940). A team
     *  without the switch gets none of these, so `groupLinksOn` tells the two apart and
     *  nothing new is drawn. `myRole` is `null` for a person with no role (key still present). */
    myRole?: "owner" | "manager" | "admin" | null;
    roles?: { userId: string; role: "owner" | "manager" }[];
    membersPolicy?: "anyone" | "managers";
    effectivePolicy?: "anyone" | "managers";
    locked?: boolean;
    lockReason?: string | null;
    linkCount?: number;
}

/** True when the server sent the group-links fields for this group (the switch is on for the
 *  team). The one test every new element hangs on. */
export const groupLinksOn = (g: Pick<MentionGroup, "membersPolicy">): boolean =>
    g.membersPolicy !== undefined;

const handle = (e: unknown, label: string): null => {
    console.error(`[mentionGroupsApi] ${label} failed:`, e);
    return null;
};

export const listMentionGroups = async (
    accessToken: string,
    teamId: string
): Promise<MentionGroup[]> => {
    const api = authApi(accessToken);
    if (!api) return [];
    try {
        const res = await api.get(`/mention-group/?team_id=${encodeURIComponent(teamId)}`);
        return (res.data?.mentionGroups ?? []) as MentionGroup[];
    } catch (e) {
        handle(e, "list");
        return [];
    }
};

export const createMentionGroup = async (
    accessToken: string,
    payload: {
        team_id: string;
        group_name: string;
        description?: string;
        created_by: string;
    }
): Promise<MentionGroup | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.post(`/mention-group/`, payload);
        return res.data as MentionGroup;
    } catch (e) {
        return handle(e, "create");
    }
};

export const updateMentionGroup = async (
    accessToken: string,
    payload: {
        group_id: number;
        group_name?: string;
        description?: string;
        members_policy?: "anyone" | "managers";
    }
): Promise<MentionGroup | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.put(`/mention-group/`, payload);
        return res.data as MentionGroup;
    } catch (e) {
        return handle(e, "update");
    }
};

export const deleteMentionGroup = async (
    accessToken: string,
    groupId: number,
    keepPeople = true
): Promise<boolean> => {
    const api = authApi(accessToken);
    if (!api) return false;
    try {
        // `keep_people` matters only for a group linked to places (MIP-2940): false removes the
        // people it brought in. The default is the server's own.
        await api.delete(
            `/mention-group/?group_id=${groupId}${keepPeople ? "" : "&keep_people=false"}`
        );
        return true;
    } catch (e) {
        handle(e, "delete");
        return false;
    }
};

/**
 * The same DELETE for a page that is going away (the Undo window had not ended
 * when the tab closed): axios is abandoned with the page, a `fetch` with
 * `keepalive` is not. Fire and forget.
 */
export const deleteMentionGroupOnExit = (
    accessToken: string,
    groupId: number,
    keepPeople = true
): void => {
    if (!accessToken || typeof fetch !== "function") return;
    try {
        void fetch(
            `${import.meta.env.VITE_API_BASE_URL}/mention-group/?group_id=${groupId}${keepPeople ? "" : "&keep_people=false"}`,
            {
                method: "DELETE",
                keepalive: true,
                headers: { Authorization: `Bearer ${accessToken}` },
            }
        ).catch(() => undefined);
    } catch {
        // Never let this break a page transition.
    }
};

export const addMentionGroupMembers = async (
    accessToken: string,
    payload: { group_id: number; user_ids: string[]; added_by: string }
): Promise<{ groupId: number; memberUserIds: string[]; memberCount: number } | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.post(`/mention-group/members/`, payload);
        return res.data;
    } catch (e) {
        return handle(e, "addMembers");
    }
};

export const removeMentionGroupMember = async (
    accessToken: string,
    payload: { group_id: number; user_id: string }
): Promise<{ groupId: number; memberUserIds: string[]; memberCount: number } | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.delete(
            `/mention-group/members/?group_id=${payload.group_id}&user_id=${encodeURIComponent(
                payload.user_id
            )}`
        );
        return res.data;
    } catch (e) {
        return handle(e, "removeMember");
    }
};

/** May this person change the group's own settings (roles, who can change members, links)? */
export const isGroupAdmin = (g: Pick<MentionGroup, "myRole">): boolean =>
    g.myRole === "owner" || g.myRole === "admin";
