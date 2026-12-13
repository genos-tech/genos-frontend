// Makes the web copies of the short clips the public pages show (`src/lp/kit/Clip.tsx`), from the
// full clips the video pipeline writes (genos-platform/video: `<name>-1080p60.mp4` and
// `<name>-poster.png`). Per clip, in public/lp/clips:
//
//   <name>.mp4       1600x900, 30 fps, no sound, at most MAX_BYTES
//   <name>.webp      the still, 800 wide; `<name>@2x.webp` is 1600 wide
//
// The catalogue prefix of a name (C1-, H3-) is dropped. A clip with much movement is encoded again
// at a lower quality until it fits. A new clip also needs a line in src/lp/kit/clips.ts.
//
// Usage: FFMPEG=/path/to/ffmpeg node scripts/lp-clips.mjs <clip-1080p60.mp4> [...]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const MAX_BYTES = 800_000;
const QUALITIES = [25, 27, 29, 31, 33];
const SUFFIX = "-1080p60.mp4";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "lp", "clips");

const ffmpeg = (...args) => execFileSync(FFMPEG, ["-v", "error", "-y", ...args]);

const encode = (source, target) => {
    for (const crf of QUALITIES) {
        // prettier-ignore
        ffmpeg("-i", source, "-an", "-map_metadata", "-1",
            "-vf", "fps=30,scale=1600:900:flags=lanczos",
            "-c:v", "libx264", "-preset", "veryslow", "-crf", String(crf),
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", target);
        const { size } = statSync(target);
        if (size <= MAX_BYTES) return `${Math.round(size / 1000)} kB, crf ${crf}`;
    }
    throw new Error(`${target} does not fit in ${MAX_BYTES} bytes`);
};

mkdirSync(out, { recursive: true });
for (const source of process.argv.slice(2)) {
    if (!source.endsWith(SUFFIX)) throw new Error(`not a full clip (*${SUFFIX}): ${source}`);
    const still = source.replace(SUFFIX, "-poster.png");
    if (!existsSync(still)) throw new Error(`no still beside ${source}`);
    const name = basename(source, SUFFIX).replace(/^[A-Z]\d+-/, "");
    for (const [file, width] of [
        [`${name}.webp`, 800],
        [`${name}@2x.webp`, 1600],
    ]) {
        // prettier-ignore
        ffmpeg("-i", still, "-vf", `scale=${width}:-2:flags=lanczos`,
            "-c:v", "libwebp", "-quality", "82", "-compression_level", "6", join(out, file));
    }
    console.log(`${name}: ${encode(source, join(out, `${name}.mp4`))}`);
}
