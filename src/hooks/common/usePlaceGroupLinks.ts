import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "../../context/authState";
import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import {
    GroupLink,
    LinkTargetType,
    listPlaceLinks,
    PlaceLinkMember,
} from "../../services/mentionGroupLinksApi";
import { groupLinksOn } from "../../services/mentionGroupsApi";

export type PlaceGroupLinks = {
    /** True only for a team the server turned group links on for. Off: nothing is fetched. */
    enabled: boolean;
    links: GroupLink[];
    /** Per person: the groups that hold them here and whether they are also there by hand. */
    byUser: Record<string, PlaceLinkMember>;
    reload: () => Promise<void>;
};

/**
 * The group links on one place (a project, a group chat) and who they hold, for the member list's
 * "via @design" lines and its "Synced with" strip (MIP-2940). It asks the server nothing while the
 * team's mention groups carry no link fields, so a team without the switch makes no request.
 */
export const usePlaceGroupLinks = (
    target: { teamId: string; targetType: LinkTargetType; targetId: string } | null,
    open: boolean
): PlaceGroupLinks => {
    const { accessToken } = useAuth();
    const { mentionGroups } = useMentionGroupsContext();
    const enabled = !!target && mentionGroups.some(groupLinksOn);
    const [data, setData] = useState<{ links: GroupLink[]; members: PlaceLinkMember[] } | null>(
        null
    );
    const teamId = target?.teamId;
    const targetType = target?.targetType;
    const targetId = target?.targetId;

    const reload = useCallback(async () => {
        if (!enabled || !accessToken || !teamId || !targetType || !targetId) return;
        const res = await listPlaceLinks(accessToken, {
            team_id: teamId,
            target_type: targetType,
            target_id: targetId,
        });
        setData(res);
    }, [enabled, accessToken, teamId, targetType, targetId]);

    useEffect(() => {
        if (open) void reload();
        else setData(null);
    }, [open, reload]);

    const byUser = useMemo(() => {
        const out: Record<string, PlaceLinkMember> = {};
        for (const m of data?.members ?? []) out[m.userId] = m;
        return out;
    }, [data]);

    return { enabled, links: enabled ? (data?.links ?? []) : [], byUser, reload };
};
