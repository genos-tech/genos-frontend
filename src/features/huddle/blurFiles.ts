/**
 * Where the program that works out the blur is served from (MIP-3897). `scripts/blurAssets.ts`
 * puts the files of `@mediapipe/tasks-vision` there; the version in the name is that package's,
 * which lets them be cached for good.
 */
export const TASKS_VISION_DIR = "assets/tasks-vision-0.10.14";

/** The one for processors with SIMD, and the one for those without. */
export const TASKS_VISION_FILES = [
    "vision_wasm_internal.js",
    "vision_wasm_internal.wasm",
    "vision_wasm_nosimd_internal.js",
    "vision_wasm_nosimd_internal.wasm",
] as const;
