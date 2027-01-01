/**
 * Pure rules for the first workspace of a new person (MIP-3427). The server has the last word
 * (`POST /team/start/` refuses anyone who has or had a team, was invited, asked to join, is a guest
 * or a demo account); these rules only keep the app from asking when the answer is known.
 */

/** The longest part of a person's name that goes into the workspace name. */
const NAME_PART_MAX = 30;

/**
 * Whether the team page should ask for a first workspace. Every condition is a reason NOT to:
 *
 *  - the team list has not loaded, or failed (`teams` is null): nothing is known about the person.
 *  - they have a team: they have one already.
 *  - an invite waits to be redeemed: they came for that team.
 *  - they came to the page to choose (leaving a team, joining by id, another team): `choose`.
 */
export const shouldStartFirstWorkspace = (input: {
    teams: readonly unknown[] | null;
    hasPendingInvite: boolean;
    choose: boolean;
}): boolean =>
    input.teams !== null && input.teams.length === 0 && !input.hasPendingInvite && !input.choose;

/**
 * "<name>'s workspace" in the person's language. `template` has `{name}`; `fallback` is used for an
 * empty name, and for one that is an email address (it must not become a team name). A long name
 * is cut by characters, not code units, so an emoji or a Japanese name is never split in two.
 */
export const firstWorkspaceName = (
    userName: string | null | undefined,
    template: string,
    fallback: string
): string => {
    const tidy = Array.from((userName ?? "").replace(/\s+/g, " ").trim());
    const name = tidy.slice(0, NAME_PART_MAX).join("").trim();
    if (!name || name.includes("@")) return fallback;
    return template.replace("{name}", name);
};

/**
 * The one workspace to open without asking (MIP-4255): right after a sign-in, when there is
 * nothing to choose. Every other visit to the team page, and every visit with more than one team
 * or an invite waiting, shows the page as before.
 */
export const teamToOpenAfterSignIn = <T>(input: {
    teams: readonly T[] | null;
    hasPendingInvite: boolean;
    choose: boolean;
    justSignedIn: boolean;
}): T | null =>
    input.justSignedIn && input.teams?.length === 1 && !input.hasPendingInvite && !input.choose
        ? input.teams[0]
        : null;

// This tab's sign-in has just sent the person to the team page. sessionStorage: it is this tab's
// journey only, and it survives whatever redirects the form and the guards do on the way.
const SIGNED_IN_KEY = "genos-just-signed-in";

export const markJustSignedIn = (): void => {
    try {
        sessionStorage.setItem(SIGNED_IN_KEY, "1");
    } catch {
        // Private mode: the person picks their workspace, as before.
    }
};

/** Once: reading it clears it. */
export const takeJustSignedIn = (): boolean => {
    try {
        const marked = sessionStorage.getItem(SIGNED_IN_KEY) !== null;
        sessionStorage.removeItem(SIGNED_IN_KEY);
        return marked;
    } catch {
        return false;
    }
};
