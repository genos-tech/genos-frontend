import { Suspense, useEffect, useSyncExternalStore } from "react";

import { lazyScreen } from "../../utils/preloadableLazy";
import { aiConsentAsked, answerAiConsent, subscribeAiConsent } from "./aiConsent";

/** The dialog's code could not be fetched: the request stays refused. */
const NotAsked = () => {
    useEffect(() => answerAiConsent(false), []);
    return null;
};

const AiConsentDialog = lazyScreen(() => import("./AiConsentDialog"), NotAsked);

/** Mounted once. The dialog is fetched only when the server asks for the person's yes. */
export const AiConsentHost = () => {
    const asked = useSyncExternalStore(subscribeAiConsent, aiConsentAsked);
    if (!asked) return null;
    return (
        <Suspense fallback={null}>
            <AiConsentDialog />
        </Suspense>
    );
};
