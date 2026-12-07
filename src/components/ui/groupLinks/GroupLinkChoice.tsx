import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Button, Option, Radio, RadioGroup, Select, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { MentionGroup } from "../../../services/mentionGroupsApi";
import { g } from "../../../theme/tokens";
import { RadioCardText } from "./RadioCardText";

export type GroupLinkMode = "sync" | "once";

type Props = {
    /** "@design" or "@design, @eng": the words the choice speaks of. */
    groupLabel: string;
    /** People who would be added by hand mode: eligible and not already in. */
    count: number;
    /** People of the groups who are already in the place. */
    alreadyIn: number;
    mode: GroupLinkMode;
    onModeChange: (mode: GroupLinkMode) => void;
    place: "project" | "chat" | "note" | "folder";
    /** The place is private: the group's member list gets locked while linked. */
    privatePlace: boolean;
    /** Whether the person may keep a group in sync here (a place manager). When not, only the
     *  one-time choice is offered. */
    canLink: boolean;
    /** Roles a synced person can get (a project: viewer or editor). Empty: no role choice. */
    roles?: ("viewer" | "editor")[];
    role?: "viewer" | "editor";
    onRoleChange?: (role: "viewer" | "editor") => void;
    popupZIndex?: number;
    /** The groups picked: the warning names who can change their members (their roles and
     *  members policy come with the group). */
    groups?: MentionGroup[];
    /** Name of a person by id, for the warning; people it cannot name are left out. */
    nameOf?: (userId: string) => string | undefined;
};

/** Names shown in the warning before "and N more". */
const WARN_NAMES = 3;

const card = (selected: boolean) => ({
    p: 1.25,
    borderRadius: g.radius.md,
    border: `1px solid ${selected ? g.accent.border : g.border.subtle}`,
    backgroundColor: selected ? g.accent.subtle : "transparent",
    alignItems: "flex-start",
    "--Radio-gap": "10px",
});

/**
 * The choice that appears under the picker once a group is picked: keep it in sync (a link) or add
 * the people one time. It only ever renders for a team that has group links on (the caller gates).
 */
export const GroupLinkChoice = ({
    groupLabel,
    count,
    alreadyIn,
    mode,
    onModeChange,
    place,
    privatePlace,
    canLink,
    roles,
    role,
    onRoleChange,
    popupZIndex,
    groups = [],
    nameOf,
}: Props) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const placeWord = {
        project: s.placeProject,
        chat: s.placeChat,
        note: s.placeNote,
        folder: s.placeFolder,
    }[place];
    const effective: GroupLinkMode = canLink ? mode : "once";
    // Who can change the members of the picked groups. A private place forces the group's
    // list to owners and managers once linked, so only a public place can stay open to all.
    const anyone =
        !privatePlace &&
        groups.some((gr) => (gr.effectivePolicy ?? gr.membersPolicy) === "anyone");
    const ownerIds = [...new Set(groups.flatMap((gr) => (gr.roles ?? []).map((r) => r.userId)))];
    const owners = ownerIds.map((id) => nameOf?.(id)).filter((n): n is string => !!n);
    const shown = owners.slice(0, WARN_NAMES).join(", ");
    const namesLine =
        ownerIds.length === 0
            ? fmt(s.warnNoOwner, { group: groupLabel })
            : owners.length === 0
              ? ""
              : fmt(s.warnNames, {
                    names:
                        owners.length > WARN_NAMES
                            ? fmt(s.warnNamesMore, {
                                  names: shown,
                                  count: owners.length - WARN_NAMES,
                              })
                            : shown,
                });
    return (
        <Box sx={{ mb: 2, display: "flex", flexDirection: "column", gap: 1 }}>
            <RadioGroup
                aria-label={s.choiceLabel}
                sx={{ gap: 1 }}
                value={effective}
                onChange={(e) => onModeChange(e.target.value as GroupLinkMode)}
            >
                {canLink && (
                    <Radio
                        slotProps={{ root: { sx: card(effective === "sync") } }}
                        value="sync"
                        label={
                            <RadioCardText
                                body={fmt(s.keepInSyncBody, { group: groupLabel })}
                                title={s.keepInSync}
                            />
                        }
                    />
                )}
                <Radio
                    slotProps={{ root: { sx: card(effective === "once") } }}
                    value="once"
                    label={
                        <RadioCardText
                            body={fmt(s.addNowBody, { group: groupLabel, place: placeWord })}
                            title={fmt(s.addNow, { count })}
                        />
                    }
                />
            </RadioGroup>
            {!canLink && (
                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                    {fmt(s.onlyOnce, { place: placeWord })}
                </Typography>
            )}
            {effective === "sync" && (
                <Box
                    role="note"
                    sx={{
                        display: "flex",
                        gap: 1,
                        p: 1.25,
                        borderRadius: g.radius.md,
                        backgroundColor: g.warning.subtle,
                        color: g.warning.text,
                    }}
                >
                    <WarningAmberRoundedIcon sx={{ fontSize: 18, mt: "1px" }} />
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0 }}>
                        <Typography level="title-sm" sx={{ color: "inherit" }}>
                            {s.warnTitle}
                        </Typography>
                        <Typography level="body-xs" sx={{ color: "inherit" }}>
                            {fmt(
                                anyone
                                    ? s.warnAnyone
                                    : privatePlace
                                      ? s.warnPrivate
                                      : s.warnManagers,
                                { group: groupLabel, place: placeWord }
                            )}
                        </Typography>
                        {!anyone && (
                            <Typography level="body-xs" sx={{ color: "inherit" }}>
                                {namesLine}
                            </Typography>
                        )}
                        <Box>
                            <Button
                                color="warning"
                                size="sm"
                                variant="outlined"
                                onClick={() => onModeChange("once")}
                            >
                                {s.warnAction}
                            </Button>
                        </Box>
                    </Box>
                </Box>
            )}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    flexWrap: "wrap",
                }}
            >
                {effective === "sync" && roles && roles.length > 0 && role && onRoleChange ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                            {s.roleLabel}
                        </Typography>
                        <Select
                            aria-label={s.roleLabel}
                            size="sm"
                            value={role}
                            slotProps={{
                                listbox: { sx: { zIndex: popupZIndex ?? undefined } },
                            }}
                            onChange={(_, v) => v && onRoleChange(v)}
                        >
                            {roles.map((r) => (
                                <Option key={r} value={r}>
                                    {t.common.memberRoles[r]}
                                </Option>
                            ))}
                        </Select>
                    </Box>
                ) : (
                    <span />
                )}
                {alreadyIn > 0 && (
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {fmt(s.alreadyIn, { count: alreadyIn })}
                    </Typography>
                )}
            </Box>
        </Box>
    );
};
