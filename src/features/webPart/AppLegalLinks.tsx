/** Settings → Account on a page of the phone app: the privacy policy and the terms, which the App
 *  Store wants reachable inside an app. */
import { Box, Divider, Link } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import { PRIVACY_PATH, TERMS_PATH } from "../admin/legalPaths";
import { openInApp } from "./webPart";

export const AppLegalLinks = () => {
    const { t } = useTranslation(withSettings);
    const m = t.settings.legal;
    const links = [
        [PRIVACY_PATH, m.privacy],
        [TERMS_PATH, m.terms],
    ] as const;
    return (
        <>
            <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 3 }}>
                {links.map(([path, label]) => (
                    <Link
                        key={path}
                        href={path}
                        level="title-sm"
                        sx={{ minHeight: 44 }}
                        onClick={(event) => {
                            event.preventDefault();
                            openInApp(path);
                        }}
                    >
                        {label}
                    </Link>
                ))}
            </Box>
            <Divider />
        </>
    );
};
