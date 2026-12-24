import { useState } from "react";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import NotificationsOffOutlinedIcon from "@mui/icons-material/NotificationsOffOutlined";
import SpeakerNotesOffOutlinedIcon from "@mui/icons-material/SpeakerNotesOffOutlined";
import UnfoldLessRoundedIcon from "@mui/icons-material/UnfoldLessRounded";
import { Box } from "@mui/joy";

import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { fmt, useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { g, type } from "../../theme/tokens";
import { useBlockActions } from "./useBlockActions";

type Props = {
    person: { userId: string; userName: string };
    hostZIndex?: number;
    onClose: () => void;
};

/** "Block Viktor Hale?" with what it does, one icon and one line each. */
export const BlockDialog = ({ person, hostZIndex, onClose }: Props) => {
    const { t } = useTranslation(withSafety);
    const b = t.safety.block;
    const name = person.userName;
    const { block } = useBlockActions();
    const [error, setError] = useState<string | null>(null);

    const effects = [
        { icon: SpeakerNotesOffOutlinedIcon, text: b.noMessages },
        { icon: NotificationsOffOutlinedIcon, text: b.noNotifications },
        { icon: UnfoldLessRoundedIcon, text: b.folded },
    ];

    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmLabel={b.confirm}
            error={error}
            hostZIndex={hostZIndex}
            icon={<BlockRoundedIcon />}
            title={fmt(b.title, { name })}
            destructive
            open
            onClose={onClose}
            onConfirm={async () => {
                setError(null);
                const res = await block(person);
                if (res.error) setError(res.error);
                else onClose();
            }}
        >
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
                {effects.map(({ icon: Icon, text }) => (
                    <Box
                        key={text}
                        component="li"
                        sx={{
                            ...type("body-sm"),
                            alignItems: "center",
                            color: g.text.primary,
                            display: "flex",
                            gap: 1.25,
                        }}
                    >
                        <Icon
                            sx={{ color: g.text.secondary, flexShrink: 0, fontSize: 18 }}
                            aria-hidden
                        />
                        {text}
                    </Box>
                ))}
            </Box>
            <Box sx={{ ...type("body-xs"), color: g.text.secondary, mt: 1.5 }}>
                {fmt(b.notTold, { name })}
            </Box>
        </ConfirmDialog>
    );
};
