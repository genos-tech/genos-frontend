import { useState } from "react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { Link } from "@mui/joy";

import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { useAuth } from "../../context/authState";
import { useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import { saveAiConsent } from "../../services/aiConsent";
import { PRIVACY_PATH } from "../admin/legalPaths";
import { SPOTLIGHT_Z_INDEX } from "../spotlight/zIndex";
import { answerAiConsent } from "./aiConsent";
import { openInApp } from "./webPart";

const AiConsentDialog = () => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withSettings);
    const m = t.settings.aiConsent;
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    const allow = async () => {
        setSaving(true);
        setProblem(null);
        const result = await saveAiConsent(accessToken, true);
        setSaving(false);
        if (result === "saved") answerAiConsent(true);
        else setProblem(m[result]);
    };

    return (
        <ConfirmDialog
            busy={saving}
            cancelLabel={m.notNow}
            confirmLabel={m.allow}
            description={m.body}
            error={problem}
            // Above the Ask Genos overlay, which is one of the places that asks.
            hostZIndex={SPOTLIGHT_Z_INDEX}
            icon={<AutoAwesomeRoundedIcon />}
            title={m.title}
            tone="brand"
            open
            onClose={() => answerAiConsent(false)}
            onConfirm={() => void allow()}
        >
            <Link
                href={PRIVACY_PATH}
                level="body-sm"
                onClick={(event) => {
                    event.preventDefault();
                    openInApp(PRIVACY_PATH);
                }}
            >
                {m.privacy}
            </Link>
        </ConfirmDialog>
    );
};

export default AiConsentDialog;
