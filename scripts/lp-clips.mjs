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
// A film of the home page is made with `--film <name>` from the approved film's folder:
// `film/<name>.mp4` with `film/<name>.webp` (the whole film with music, from hero-web.mp4 and
// hero-poster.png) and a muted loop (from hero-loop.mp4 and its poster) as the clip `hero-loop` for
// the film `hero`, or as the clip `<name>` for any other film.
//
// Usage: FFMPEG=/path/to/ffmpeg node scripts/lp-clips.mjs <clip-1080p60.mp4> [...]
//        FFMPEG=/path/to/ffmpeg node scripts/lp-clips.mjs --film <name> <film folder>

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const MAX_BYTES = 800_000;
const MAX_FILM_BYTES = 6_000_000;
const QUALITIES = [25, 27, 29, 31, 33];
const SUFFIX = "-1080p60.mp4";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "lp", "clips");

const ffmpeg = (...args) => execFileSync(FFMPEG, ["-v", "error", "-y", ...args]);

const encode = (source, target, maxBytes = MAX_BYTES, sound = ["-an"]) => {
    for (const crf of QUALITIES) {
        // prettier-ignore
        ffmpeg("-i", source, ...sound, "-map_metadata", "-1",
            "-vf", "fps=30,scale=1600:900:flags=lanczos",
            "-c:v", "libx264", "-preset", "veryslow", "-crf", String(crf),
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", target);
        const { size } = statSync(target);
        if (size <= maxBytes) return `${Math.round(size / 1000)} kB, crf ${crf}`;
    }
    throw new Error(`${target} does not fit in ${maxBytes} bytes`);
};

const still = (source, target, width) =>
    // prettier-ignore
    ffmpeg("-i", source, "-vf", `scale=${width}:-2:flags=lanczos`,
        "-c:v", "libwebp", "-quality", "82", "-compression_level", "6", target);

const clip = (name, source, poster) => {
    still(poster, join(out, `${name}.webp`), 800);
    still(poster, join(out, `${name}@2x.webp`), 1600);
    console.log(`${name}: ${encode(source, join(out, `${name}.mp4`))}`);
};

mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
if (args[0] === "--film") {
    const [, name, from] = args;
    clip(
        name === "hero" ? "hero-loop" : name,
        join(from, "hero-loop.mp4"),
        join(from, "hero-loop-poster.png")
    );
    const film = join(out, "..", "film");
    mkdirSync(film, { recursive: true });
    still(join(from, "hero-poster.png"), join(film, `${name}.webp`), 1600);
    const sound = ["-c:a", "aac", "-b:a", "128k"];
    const made = encode(
        join(from, "hero-web.mp4"),
        join(film, `${name}.mp4`),
        MAX_FILM_BYTES,
        sound
    );
    console.log(`film/${name}: ${made}`);
} else {
    for (const source of args) {
        if (!source.endsWith(SUFFIX)) throw new Error(`not a full clip (*${SUFFIX}): ${source}`);
        const poster = source.replace(SUFFIX, "-poster.png");
        if (!existsSync(poster)) throw new Error(`no still beside ${source}`);
        clip(basename(source, SUFFIX).replace(/^[A-Z]\d+-/, ""), source, poster);
    }
}
