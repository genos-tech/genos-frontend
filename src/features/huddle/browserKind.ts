export type BrowserKind = "chrome" | "firefox" | "safari" | "ios" | "desktop" | "desktopAsks";

/** Which steps allow the microphone here. Edge, Android and the rest do as Chrome does. */
export const browserKind = (
    agent: string = navigator.userAgent,
    touchPoints: number = navigator.maxTouchPoints
): BrowserKind => {
    // The desktop app: on a Mac the system asks; on Windows and Linux the app asks, and keeps
    // the answer in its own Settings.
    if (window.genosDesktop) return /Macintosh/.test(agent) ? "desktop" : "desktopAsks";
    // An iPad says it is a Mac, and has a touch screen. Every iPhone browser asks the phone.
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1))
        return "ios";
    if (/Firefox\//.test(agent)) return "firefox";
    if (/Safari\//.test(agent) && !/Chrome\/|Chromium\/|Edg\//.test(agent)) return "safari";
    return "chrome";
};

/** Phones have no way to share a screen from a browser, even where the function exists. */
export const canShareScreen = (): boolean =>
    typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
    !window.matchMedia("(hover: none) and (pointer: coarse)").matches;

let canBlurHere: boolean | undefined;

/** Whether this browser can blur what is behind me (MIP-3897): asked once. */
export const canBlur = (): boolean =>
    (canBlurHere ??=
        typeof WebAssembly === "object" &&
        typeof OffscreenCanvas !== "undefined" &&
        typeof VideoFrame !== "undefined" &&
        typeof createImageBitmap !== "undefined" &&
        // A processed picture is made from the stream itself, or drawn on a canvas and read back.
        (typeof (window as { MediaStreamTrackProcessor?: unknown }).MediaStreamTrackProcessor !==
            "undefined" ||
            "captureStream" in HTMLCanvasElement.prototype) &&
        Boolean(document.createElement("canvas").getContext("webgl2")));
