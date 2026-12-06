import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { Box, Option, Radio, RadioGroup, Select, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";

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
    place: "project" | "chat";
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
};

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
}: Props) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const placeWord = place === "project" ? s.placeProject : s.placeChat;
    const effective: GroupLinkMode = canLink ? mode : "once";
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
                            <Box>
                                <Typography level="title-sm" sx={{ color: g.text.primary }}>
                                    {s.keepInSync}
                                </Typography>
                                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                                    {fmt(s.keepInSyncBody, { group: groupLabel })}
                                </Typography>
                            </Box>
                        }
                    />
                )}
                <Radio
                    slotProps={{ root: { sx: card(effective === "once") } }}
                    value="once"
                    label={
                        <Box>
                            <Typography level="title-sm" sx={{ color: g.text.primary }}>
                                {fmt(s.addNow, { count })}
                            </Typography>
                            <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                                {fmt(s.addNowBody, { group: groupLabel, place: placeWord })}
                            </Typography>
                        </Box>
                    }
                />
            </RadioGroup>
            {!canLink && (
                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                    {fmt(s.onlyOnce, { place: placeWord })}
                </Typography>
            )}
            {effective === "sync" && privatePlace && (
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
                    <LockOutlinedIcon sx={{ fontSize: 16, mt: "2px" }} />
                    <Typography level="body-xs" sx={{ color: "inherit" }}>
                        {fmt(s.privateLock, { group: groupLabel, place: placeWord })}
                    </Typography>
                </Box>
            )}
            {effective === "sync" && (
                <Box
                    role="note"
                    sx={{
                        display: "flex",
                        gap: 1,
                        p: 1.25,
                        borderRadius: g.radius.md,
                        backgroundColor: g.bg.subtle,
                    }}
                >
                    <InfoOutlinedIcon sx={{ fontSize: 16, mt: "2px", color: g.text.secondary }} />
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {fmt(s.ownersNote, { group: groupLabel })}
                    </Typography>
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
