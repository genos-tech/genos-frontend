/**
 * Blurs what is behind me (MIP-3897), worked out in this browser. The only file that imports
 * `@livekit/track-processors`; it is fetched when somebody blurs, never before. Its program and
 * its model come from Genos itself.
 */
import { BackgroundProcessor } from "@livekit/track-processors";

import { TASKS_VISION_DIR } from "./blurFiles";
import modelUrl from "./models/selfie_segmenter.tflite?url";

let made = 0;

/** One per camera track: a track that stops takes its processor with it. */
export const createBlur = () => {
    // Where the browser draws through a hidden canvas, the library finds it again by this name:
    // two pictures under one name would be drawn over each other.
    const name = `genos-blur-${(made += 1)}`;
    const processor = BackgroundProcessor(
        {
            mode: "background-blur",
            assetPaths: {
                tasksVisionFileSet: `${import.meta.env.BASE_URL}${TASKS_VISION_DIR}`,
                modelAssetPath: modelUrl,
            },
        },
        name
    );
    // The library's own `destroy()` leaves alone what did not finish starting.
    const init = processor.init.bind(processor);
    processor.init = async (options) => {
        try {
            await init(options);
        } catch (error) {
            await processor.transformer.destroy({ willProcessorRestart: false }).catch(() => {});
            document.querySelector(`canvas[data-livekit-processor="${name}"]`)?.remove();
            throw error;
        }
    };
    // Otherwise the first frame goes out as the camera took it, before there is a blur.
    processor.transformer.isFirstFrame = false;
    return processor;
};

/** The same blur for a picture that is only shown to me: Settings, and the check before joining. */
export const blurStream = async (source: MediaStream) => {
    const track = source.getVideoTracks()[0];
    const element = document.createElement("video");
    element.muted = true;
    element.playsInline = true;
    element.srcObject = source;
    const processor = createBlur();
    const stop = () => {
        element.srcObject = null;
        void processor.destroy().catch(() => {});
    };
    try {
        await element.play();
        await processor.init({
            kind: "video" as Parameters<typeof processor.init>[0]["kind"],
            track,
            element,
        });
        if (!processor.processedTrack) throw new Error("no blurred picture");
        return { stream: new MediaStream([processor.processedTrack]), stop };
    } catch (error) {
        stop();
        throw error;
    }
};
