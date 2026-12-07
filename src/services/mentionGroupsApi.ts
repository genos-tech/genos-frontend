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
    /** The lock's reason as a code the app translates (MIP-2962); `lockReason` stays as a fallback. */
    lockReasonCode?: "locked_private_place" | null;
    /** The first locking place the viewer can see; `null` when they see none. On the list only
     *  with `?include=lockPlace`, always on a single group's answer. */
    lockPlace?: { targetType: LinkTargetTypeName; name: string } | null;
    linkCount?: number;
    /** False while the group is locked: a team Editor with no group role then changes nothing. */
    editorsActAsOwners?: boolean;
    whoCanChangeMembers?: WhoCanChangeMembers;
}

export type LinkTargetTypeName = "project" | "channel" | "personal_note" | "team_folder";

/** Who may add or remove the members of a group, by user id (MIP-2975). The app names them from
 *  the team's profiles. */
export interface WhoCanChangeMembers {
    owners: string[];
    managers: string[];
    membersPolicy: "anyone" | "managers";
    anyoneCanChange: boolean;
    editorsActAsOwners: boolean;
}

/** Why the server refused a change to a group (MIP-2962): the rule that applied. */
export type GroupRefusalCode = "members_policy_managers" | "locked" | "not_owner";

const REFUSAL_CODES: readonly string[] = ["members_policy_managers", "locked", "not_owner"];

/** The refusal rule on a 403/409 answer, or null for any other failure. */
export const refusalCodeOf = (e: unknown): GroupRefusalCode | null => {
    const code = (e as { response?: { data?: { error_code?: unknown } } })?.response?.data
        ?.error_code;
    return typeof code === "string" && REFUSAL_CODES.includes(code)
        ? (code as GroupRefusalCode)
        : null;
};

type RefusalListener = (code: GroupRefusalCode) => void;
const refusalListeners = new Set<RefusalListener>();
/** Tell every listener which rule refused a change. */
export const emitGroupRefusal = (code: GroupRefusalCode): void =>
    refusalListeners.forEach((fn) => fn(code));

/** The editor listens here so a refused change says which rule applied, in the app's language. */
export const onGroupRefusal = (fn: RefusalListener): (() => void) => {
    refusalListeners.add(fn);
    return () => {
        refusalListeners.delete(fn);
    };
};

/** True when the server sent the group-links fields for this group (the switch is on for the
 *  team). The one test every new element hangs on. */
export const groupLinksOn = (g: Pick<MentionGroup, "membersPolicy">): boolean =>
    g.membersPolicy !== undefined;

const handle = (e: unknown, label: string): null => {
    console.error(`[mentionGroupsApi] ${label} failed:`, e);
    const code = refusalCodeOf(e);
    if (code) emitGroupRefusal(code);
    return null;
};

export const listMentionGroups = async (
    accessToken: string,
    teamId: string
): Promise<MentionGroup[]> => {
    const api = authApi(accessToken);
    if (!api) return [];
    try {
        // `include=lockPlace` names the place that locks a group (a few queries per locked group).
        const res = await api.get(
            `/mention-group/?team_id=${encodeURIComponent(teamId)}&include=lockPlace`
        );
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
