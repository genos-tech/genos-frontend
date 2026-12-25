/**
 * The publish checklist's sentences and limit messages in the reader's language (MIP-3734). The server writes them in
 * English (genos-api `services/skills/hub.py` and `service.public_problems`); each one known here is
 * shown from the catalog. A text with a sentence that is not known is shown as the server wrote it.
 */
import { fmt } from "../../../i18n";

/** The server's English for each catalog key. `{days}` and `{count}` stand for a number. */
export const SERVER_SENTENCES = {
    planOk: "Core plan or above",
    planNeeded: "Publishing needs the Core plan",
    emailOk: "Email verified",
    emailNeeded: "Verify your email",
    ageOk: "Account at least {days} days old",
    ageNeeded: "Your account must be {days} days old",
    handleOk: "Public handle chosen",
    handleNeeded: "Choose a public handle",
    detailsOk: "Title, description, a tag, and no chips, images or workspace links",
    privateOk: "No secrets, emails, phone numbers or teammates' names",
    scanOk: "The automatic safety check found nothing to look at",
    scanHeld:
        "The automatic safety check flagged the text: a Genos operator will look at it before it is listed",
    planProblem: "Publishing needs the Core plan or above.",
    emailProblem: "Verify your email before you publish.",
    ageProblem: "Your account must be at least {days} days old to publish.",
    termsProblem: "Confirm the content terms and the license before you publish.",
    handleProblem: "Choose a public handle.",
    addTitle: "Add a title.",
    addDescription: "Add a description.",
    addTag: "Add at least one tag.",
    emptyText: "The skill text is empty.",
    noChips: "A public skill cannot contain @ and # chips. Remove them.",
    noMedia: "A public skill cannot contain images and attachments. Remove them.",
    noLinks: "A public skill cannot contain links into your workspace. Remove them.",
    secret: "The text looks like it contains a secret (a key, a token or a password).",
    emailAddress: "The text contains an email address. Remove it before it is public.",
    phoneNumber: "The text contains a phone number. Remove it before it is public.",
    teammate: "The text names a person from your team. Remove the name.",
    dayLimit: "You can publish {count} times a day. Try again tomorrow.",
    publicLimit: "You can have {count} public skills. Make one private first.",
} as const;

export type ServerSentenceKey = keyof typeof SERVER_SENTENCES;

const PATTERNS = (Object.entries(SERVER_SENTENCES) as Array<[ServerSentenceKey, string]>)
    // Longest first: "Choose a public handle." before "Choose a public handle".
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([key, sentence]) => ({
        key,
        pattern: new RegExp(
            `^${sentence.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(days|count)\}/, "(\\d+)")}(?= |$)`
        ),
    }));

/** `text` (one sentence, or several in a row) in the catalog's words. */
export function publishServerText(
    text: string,
    catalog: Record<ServerSentenceKey, string>
): string {
    const out: string[] = [];
    let rest = text.trim();
    while (rest !== "") {
        const hit = PATTERNS.find(({ pattern }) => pattern.test(rest));
        if (!hit) return text;
        const match = hit.pattern.exec(rest) as RegExpExecArray;
        const n = match[1] ?? "";
        out.push(fmt(catalog[hit.key], { count: n, days: n }));
        rest = rest.slice(match[0].length).trimStart();
    }
    // Japanese and Chinese put no space after their full stop.
    return out.join(" ").replace(/。 /g, "。");
}
