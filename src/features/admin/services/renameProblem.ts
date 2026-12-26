import type { Messages } from "../../../i18n/types";

/**
 * Why a project was not renamed, for the person who tried. The rename goes over the live
 * connection, which passes on the server's status and sentence and nothing else ("409: …"). An
 * archived project is a 409 too, so the sentence decides.
 */
export function renameProblem(error: unknown, words: Messages["common"]["profileEdit"]): string {
    const said = error instanceof Error ? error.message : "";
    return /^409: .*already uses that name/.test(said)
        ? words.projectNameTaken
        : words.renameError;
}
