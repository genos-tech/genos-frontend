/**
 * Blurs what is behind me, or puts a picture there (MIP-3897, MIP-3956), worked out in this
 * browser. The only file that imports `@livekit/track-processors`; it is fetched when somebody
 * uses a background, never before. Its program, its model and the pictures come from Genos itself.
 */
import { BackgroundProcessor } from "@livekit/track-processors";

import { PICTURE_URLS } from "./backgrounds";
import { TASKS_VISION_DIR } from "./blurFiles";
import modelUrl from "./models/selfie_segmenter.tflite?url";
import type { Effect } from "./prefs";

const modeOf = (effect: Effect) =>
    effect === "blur"
        ? { mode: "background-blur" as const }
        : { mode: "virtual-background" as const, imagePath: PICTURE_URLS[effect] };

let made = 0;

/** One per camera track: a track that stops takes its processor with it. */
export const createBackground = (effect: Effect) => {
    // Where the browser draws through a hidden canvas, the library finds it again by this name:
    // two pictures under one name would be drawn over each other.
    const name = `genos-background-${(made += 1)}`;
    const processor = BackgroundProcessor(
        {
            ...modeOf(effect),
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
            // The library goes on without a picture it could not load, and shows the room.
            const { transformer } = processor;
            const picture = transformer.options.imagePath;
            if (picture && transformer.backgroundImageAndPath?.path !== picture) {
                throw new Error("the background picture did not load");
            }
        } catch (error) {
            await processor.transformer.destroy({ willProcessorRestart: false }).catch(() => {});
            document.querySelector(`canvas[data-livekit-processor="${name}"]`)?.remove();
            throw error;
        }
    };
    // Otherwise the first frame goes out as the camera took it, before there is a background.
    processor.transformer.isFirstFrame = false;
    return processor;
};

/** Another background on a running picture: what is there stays until the new one is ready. */
export const switchBackground = (processor: unknown, effect: Effect): Promise<void> =>
    (processor as ReturnType<typeof createBackground>).switchTo(modeOf(effect));

/** The same for a picture that is only shown to me: Settings, and the check before joining. */
export const backgroundStream = async (source: MediaStream, effect: Effect) => {
    const track = source.getVideoTracks()[0];
    const element = document.createElement("video");
    element.muted = true;
    element.playsInline = true;
    element.srcObject = source;
    const processor = createBackground(effect);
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
        if (!processor.processedTrack) throw new Error("no picture with its background");
        return { stream: new MediaStream([processor.processedTrack]), stop };
    } catch (error) {
        stop();
        throw error;
    }
};
