import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { Box } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";

import { useTranslation } from "../../../i18n";
import { loadTurnstile, turnstileSiteKey } from "../utils/turnstile";

export interface TurnstileHandle {
    /** The token for this submit, waiting briefly for one still being earned. `undefined`
     *  when there is none (check off, script blocked, not completed): send without it and
     *  the server decides. */
    getToken: () => Promise<string | undefined>;
    /** A token works once: call after every submit that stays on the form. */
    reset: () => void;
}

// How long a submit waits for a check that has not finished.
const WAIT_MS = 8000;

/** The Turnstile widget (MIP-2294), placed just above a form's submit button. Renders
 *  nothing when the build has no site key. */
export const TurnstileCheck = forwardRef<TurnstileHandle>(function TurnstileCheck(_, ref) {
    const siteKey = turnstileSiteKey();
    const { locale } = useTranslation();
    const { mode } = useColorScheme();
    const boxRef = useRef<HTMLDivElement>(null);
    const widgetRef = useRef<string | null>(null);
    const tokenRef = useRef<string | undefined>(undefined);
    // The script was blocked or the widget failed: do not make a submit wait for it.
    const failedRef = useRef(false);
    const waitersRef = useRef<((token: string | undefined) => void)[]>([]);

    const settle = useCallback((token: string | undefined) => {
        tokenRef.current = token;
        waitersRef.current.splice(0).forEach((resolve) => resolve(token));
    }, []);

    useEffect(() => {
        if (!siteKey) return;
        let gone = false;
        failedRef.current = false;
        const fail = () => {
            failedRef.current = true;
            settle(undefined);
        };
        loadTurnstile().then(
            (api) => {
                if (gone || !boxRef.current) return;
                // The flexible widget is never narrower than 300px, which is wider than the
                // sign-in card on a phone: the compact one (150px) is used there.
                const narrow = boxRef.current.clientWidth > 0 && boxRef.current.clientWidth < 300;
                if (narrow) boxRef.current.style.textAlign = "center";
                widgetRef.current =
                    api.render(boxRef.current, {
                        sitekey: siteKey,
                        theme: !mode || mode === "system" ? "auto" : mode,
                        language: locale === "zh" ? "zh-cn" : locale,
                        size: narrow ? "compact" : "flexible",
                        callback: (token: string) => {
                            failedRef.current = false;
                            settle(token);
                        },
                        "expired-callback": () => {
                            tokenRef.current = undefined;
                        },
                        "error-callback": fail,
                    }) ?? null;
            },
            () => {
                if (!gone) fail();
            }
        );
        return () => {
            gone = true;
            tokenRef.current = undefined;
            if (widgetRef.current) window.turnstile?.remove(widgetRef.current);
            widgetRef.current = null;
        };
    }, [siteKey, locale, mode, settle]);

    useImperativeHandle(
        ref,
        () => ({
            getToken: () => {
                if (!siteKey || tokenRef.current || failedRef.current) {
                    return Promise.resolve(tokenRef.current);
                }
                return new Promise((resolve) => {
                    waitersRef.current.push(resolve);
                    window.setTimeout(() => resolve(tokenRef.current), WAIT_MS);
                });
            },
            reset: () => {
                tokenRef.current = undefined;
                failedRef.current = false;
                if (widgetRef.current) window.turnstile?.reset(widgetRef.current);
            },
        }),
        [siteKey]
    );

    if (!siteKey) return null;
    return <Box ref={boxRef} data-testid="turnstile-check" sx={{ minHeight: 65, minWidth: 0 }} />;
});
