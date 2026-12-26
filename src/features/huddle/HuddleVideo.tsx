import { useEffect, useRef } from "react";

import type { Picture } from "./types";

type VideoProps = {
    picture: Picture;
    fit: "cover" | "contain";
    /** My own camera, as in a mirror: the others see it the right way round. */
    mirrored?: boolean;
};

/** A camera or a screen. */
export const Video = ({ picture, fit, mirrored }: VideoProps) => {
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        picture.attach(element);
        return () => {
            picture.detach(element);
        };
    }, [picture]);
    // Muted: the sound comes from its own track.
    return (
        <video
            ref={ref}
            style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: fit,
                transform: mirrored ? "scaleX(-1)" : undefined,
            }}
            aria-hidden
            autoPlay
            muted
            playsInline
        />
    );
};
