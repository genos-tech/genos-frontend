import { useEffect, useState } from "react";
import { Box, Radio, RadioGroup, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { removeGroupLink } from "../../../services/mentionGroupLinksApi";
import { g } from "../../../theme/tokens";
import { ConfirmDialog } from "../modal/ConfirmDialog";

type Props = {
    open: boolean;
    accessToken: string;
    linkId: number;
    groupName: string;
    /** The place's name, or its kind ("1 hidden project") when the viewer cannot see it. */
    placeName: string;
    /** People the group brought in that nothing else holds: they leave on "remove". */
    brought: number;
    /** Of the people the group brought in, how many were also added by hand (they stay). */
    alsoByHand: number;
    zIndex?: number;
    onClose: () => void;
    /** After the link is gone, so the caller re-reads its lists. */
    onDone: () => void;
};

const card = (selected: boolean) => ({
    p: 1.25,
    borderRadius: g.radius.md,
    border: `1px solid ${selected ? g.accent.border : g.border.subtle}`,
    backgroundColor: selected ? g.accent.subtle : "transparent",
    alignItems: "flex-start",
    "--Radio-gap": "10px",
});

/** Unlink a group from a place: keep the people it brought in, or remove them. */
export const UnlinkGroupDialog = ({
    open,
    accessToken,
    linkId,
    groupName,
    placeName,
    brought,
    alsoByHand,
    zIndex,
    onClose,
    onDone,
}: Props) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const [keep, setKeep] = useState<"keep" | "remove">("keep");
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (open) {
            setKeep("keep");
            setError(null);
        }
    }, [open]);
    const group = `@${groupName}`;
    const lose = Math.max(brought - alsoByHand, 0);
    return (
        <ConfirmDialog
            open={open}
            title={fmt(s.unlinkTitle, { group, place: placeName })}
            description={fmt(s.unlinkDescription, { group })}
            confirmLabel={s.unlink}
            cancelLabel={t.common.actions.cancel}
            destructive
            error={error}
            zIndex={zIndex}
            onClose={onClose}
            onConfirm={async () => {
                const res = await removeGroupLink(accessToken, {
                    link_id: linkId,
                    keep_people: keep === "keep",
                });
                if (!res.ok) {
                    setError(res.error || fmt(s.unlinkFailed, { group }));
                    return;
                }
                onDone();
                onClose();
            }}
        >
            <RadioGroup
                aria-label={s.unlinkChoiceLabel}
                value={keep}
                onChange={(e) => setKeep(e.target.value as "keep" | "remove")}
                sx={{ gap: 1, mt: 1 }}
            >
                <Radio
                    value="keep"
                    label={
                        <Box>
                            <Typography level="title-sm" sx={{ color: g.text.primary }}>
                                {s.keepEveryone}
                            </Typography>
                            <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                                {fmt(s.keepEveryoneBody, { group, count: brought })}
                            </Typography>
                        </Box>
                    }
                    slotProps={{ root: { sx: card(keep === "keep") } }}
                />
                <Radio
                    value="remove"
                    label={
                        <Box>
                            <Typography level="title-sm" sx={{ color: g.text.primary }}>
                                {fmt(s.removePeople, { group })}
                            </Typography>
                            <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                                {alsoByHand > 0
                                    ? fmt(s.removePeopleBodyByHand, {
                                          count: lose,
                                          byHand: alsoByHand,
                                      })
                                    : fmt(s.removePeopleBody, { count: lose })}
                            </Typography>
                        </Box>
                    }
                    slotProps={{ root: { sx: card(keep === "remove") } }}
                />
            </RadioGroup>
        </ConfirmDialog>
    );
};
