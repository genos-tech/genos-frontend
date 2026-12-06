import { useEffect, useState } from "react";
import { Radio, RadioGroup } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { removeGroupLink } from "../../../services/mentionGroupLinksApi";
import { g } from "../../../theme/tokens";
import { ConfirmDialog } from "../modal/ConfirmDialog";
import { RadioCardText } from "./RadioCardText";

type Props = {
    open: boolean;
    accessToken: string;
    linkId: number;
    groupName: string;
    /** The place's name, or its kind ("1 hidden project") when the viewer cannot see it. */
    placeName: string;
    /** People the group brought in, when the caller knows (a member list does; a group's own
     *  settings page does not, and the copy then speaks of "the people"). */
    brought?: number;
    /** Of the people the group brought in, how many were also added by hand (they stay). */
    alsoByHand?: number;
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
    const known = brought !== undefined;
    const lose = Math.max((brought ?? 0) - (alsoByHand ?? 0), 0);
    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmLabel={s.unlink}
            description={fmt(s.unlinkDescription, { group })}
            error={error}
            open={open}
            title={fmt(s.unlinkTitle, { group, place: placeName })}
            zIndex={zIndex}
            destructive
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
                sx={{ gap: 1, mt: 1 }}
                value={keep}
                onChange={(e) => setKeep(e.target.value as "keep" | "remove")}
            >
                <Radio
                    slotProps={{ root: { sx: card(keep === "keep") } }}
                    value="keep"
                    label={
                        <RadioCardText
                            title={s.keepEveryone}
                            body={
                                known
                                    ? fmt(s.keepEveryoneBody, { group, count: brought ?? 0 })
                                    : fmt(s.keepEveryoneBodyAny, { group })
                            }
                        />
                    }
                />
                <Radio
                    slotProps={{ root: { sx: card(keep === "remove") } }}
                    value="remove"
                    label={
                        <RadioCardText
                            title={fmt(s.removePeople, { group })}
                            body={
                                !known
                                    ? fmt(s.removePeopleBodyAny, { group })
                                    : (alsoByHand ?? 0) > 0
                                      ? fmt(s.removePeopleBodyByHand, {
                                            count: lose,
                                            byHand: alsoByHand ?? 0,
                                        })
                                      : fmt(s.removePeopleBody, { count: lose })
                            }
                        />
                    }
                />
            </RadioGroup>
        </ConfirmDialog>
    );
};
