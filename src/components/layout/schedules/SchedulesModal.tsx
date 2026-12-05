import { useEffect } from "react";
import EventRepeatRoundedIcon from "@mui/icons-material/EventRepeatRounded";
import { Typography } from "@mui/joy";
import { useTheme } from "@mui/joy/styles";

import { OPEN_SKILLS_EVENT } from "../../../features/genos/skills/openSkillsList";
import type { SkillsHost } from "../../../features/genos/skills/skillsHost";
import { useTranslation } from "../../../i18n";
import { withSettings } from "../../../i18n/sections/settings";
import { g } from "../../../theme/tokens";
import { ModalFrame } from "../../ui/modal/ModalFrame";
import { SchedulesSection } from "./SchedulesSection";

type Props = {
    open: boolean;
    onClose: () => void;
    /** The team on screen; the schedules are listed and edited within it. */
    teamId: string | null | undefined;
    /** What the message editor reads from the app (MIP-2482). */
    editorHost?: SkillsHost;
};

/**
 * The schedules, outside Settings (MIP-1200): the Genos page opens the SAME
 * `SchedulesSection` that Settings > Schedules renders, in the project's dialog
 * frame, so a member who is looking at Genos does not have to find the setting.
 *
 * Layer: Joy's own modal layer, like the Settings dialog. The section raises Select
 * popups (the report, the days) that Joy pins just above that layer; a higher dialog
 * would hide them behind itself.
 */
export const SchedulesModal = ({ open, onClose, teamId, editorHost }: Props) => {
    const { t } = useTranslation(withSettings);
    const theme = useTheme();
    // "Find more skills in the Genos Hub" opens Settings (MIP-2589): this dialog steps aside.
    useEffect(() => {
        if (!open) return;
        window.addEventListener(OPEN_SKILLS_EVENT, onClose);
        return () => window.removeEventListener(OPEN_SKILLS_EVENT, onClose);
    }, [open, onClose]);
    return (
        <ModalFrame
            icon={<EventRepeatRoundedIcon sx={{ color: g.accent.text }} />}
            open={open}
            size="lg"
            title={t.settings.schedules.title}
            zIndex={theme.zIndex.modal}
            clearBottomBar
            headerDivider
            onClose={onClose}
        >
            {teamId ? (
                <SchedulesSection
                    editorHost={editorHost}
                    showHeading={false}
                    teamId={teamId}
                    onNavigateAway={onClose}
                />
            ) : (
                // The team has not resolved yet: say so rather than open an empty dialog.
                <Typography level="body-sm" role="status" sx={{ color: g.text.secondary }}>
                    {t.settings.schedules.loading}
                </Typography>
            )}
        </ModalFrame>
    );
};
