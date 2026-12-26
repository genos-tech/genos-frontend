/** Settings → Account on a page of the phone app: whether Genos may use AI for this person. */
import { useEffect, useState } from "react";
import { Alert, Box, Divider, Switch, Typography } from "@mui/joy";

import { useAuth } from "../../context/authState";
import { useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import { AiConsentState, getAiConsent, saveAiConsent } from "../../services/aiConsent";

export const AiConsentSetting = () => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withSettings);
    const m = t.settings.aiConsent;
    const [state, setState] = useState<AiConsentState | null>(null);
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void getAiConsent(accessToken).then((loaded) => {
            if (!cancelled) setState(loaded);
        });
        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    // Nothing while the server does not ask.
    if (!state?.required) return null;

    const change = async (agreed: boolean) => {
        setSaving(true);
        setProblem(null);
        const result = await saveAiConsent(accessToken, agreed);
        setSaving(false);
        if (result === "saved") setState({ ...state, agreed });
        else setProblem(m[result]);
    };

    return (
        <>
            <Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 44 }}>
                    <Typography id="ai-consent-label" level="title-sm" sx={{ flex: 1 }}>
                        {m.setting}
                    </Typography>
                    <Switch
                        checked={state.agreed}
                        disabled={saving}
                        slotProps={{ input: { "aria-labelledby": "ai-consent-label" } }}
                        onChange={(event) => void change(event.target.checked)}
                    />
                </Box>
                <Typography level="body-xs" sx={{ mt: 0.5 }}>
                    {m.settingHelp}
                </Typography>
                {problem && (
                    <Alert color="danger" size="sm" sx={{ mt: 1.5 }}>
                        {problem}
                    </Alert>
                )}
            </Box>
            <Divider />
        </>
    );
};
