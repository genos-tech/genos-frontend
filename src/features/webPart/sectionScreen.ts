import { createElement, type ComponentType, type ReactNode } from "react";

import { lazyScreen, screenWhenLoaded } from "../../utils/preloadableLazy";
import { inWebPart } from "./webPart";

/**
 * A screen of the workspace that a phone app page opens straight into. There it is drawn without
 * the fallback: a fallback holds the content back even when the code is already here (MIP-3743).
 * A browser sees no difference.
 */
export const sectionScreen = <P extends object>(
    load: () => Promise<ComponentType<P>>,
    // The failure screen takes none of the screen's props.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Failed: ComponentType<any>,
    /** Drawn while the code is still on its way. */
    pending: ReactNode
): ComponentType<P> => {
    const InBrowser = lazyScreen(
        () => load().then((component) => ({ default: component })),
        Failed
    ) as unknown as ComponentType<P>;
    const InApp = screenWhenLoaded<P>(load, Failed, pending);
    return (props: P) => createElement(inWebPart() ? InApp : InBrowser, props);
};
