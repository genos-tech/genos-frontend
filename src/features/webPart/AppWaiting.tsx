import { useLayoutEffect, useRef, useState } from "react";

import genosMark from "../../assets/genos-logo.png";
import { useTranslation } from "../../i18n";
import { appShape, keepTime, LOADING_SHAPES } from "./waitingShape";
import { appWaiting, waitStarted } from "./waitingState";

import "../../theme/appWaiting.css";

/**
 * A whole screen of the phone app on its way: the outline of that screen, the Genos light running
 * across it and the mark breathing below, exactly as the app's own cover draws it. Only transforms
 * move, so it keeps running while the page is busy.
 */
export const AppWaiting = ({ label }: { label?: string }) => {
    const { t } = useTranslation();
    const [shape] = useState(appShape);
    const root = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        keepTime(root.current);
        return waitStarted();
    }, []);
    return (
        <div
            ref={root}
            aria-busy="true"
            aria-label={label ?? t.common.feedback.loading}
            className="app-waiting"
            data-app-waiting={shape}
            role="status"
        >
            <div aria-hidden="true">
                {LOADING_SHAPES[shape].map((line, index) => (
                    <div
                        key={index}
                        className="app-waiting-line"
                        style={{ height: line.height, marginBottom: line.after }}
                    >
                        {line.pieces.map((piece, at) =>
                            typeof piece === "object" ? (
                                <span key={at} style={{ width: piece.space }} />
                            ) : (
                                <span
                                    key={at}
                                    className="app-waiting-bone"
                                    style={{ width: piece, borderRadius: line.radius }}
                                />
                            )
                        )}
                    </div>
                ))}
            </div>
            <img alt="" aria-hidden="true" className="app-waiting-mark" src={genosMark} />
        </div>
    );
};

appWaiting.Look = AppWaiting;
