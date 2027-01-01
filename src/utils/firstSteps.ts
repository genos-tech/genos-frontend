/**
 * The address of the first steps of a new person (MIP-4187). One place: the sign-up flow, Settings
 * and the Inbox's agent tab all go here. Nothing else is imported, so any chunk can take it.
 *
 * The address holds where the person is (`?step=`), so a reload, or coming back from Claude, lands
 * on the same step. With no step the page picks one from what Genos knows.
 */
export const FIRST_STEPS_PATH = "/first-steps";

export type FirstStep = "where" | "connect" | "job" | "done" | "look";

/** How the person uses Claude: the app (or claude.ai), or Claude Code. */
export type ClaudeUse = "app" | "code";

export const JOB_KINDS = ["code", "marketing", "research", "business"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export interface FirstStepsPlace {
    step: FirstStep;
    use: ClaudeUse;
    work: JobKind;
}

const STEPS: readonly FirstStep[] = ["where", "connect", "job", "done", "look"];

/** The place an address names. `step` is null for the bare address. */
export const readFirstStepsPlace = (
    search: string
): Omit<FirstStepsPlace, "step"> & { step: FirstStep | null } => {
    const params = new URLSearchParams(search);
    const step = params.get("step");
    const work = params.get("work");
    return {
        step: STEPS.find((s) => s === step) ?? null,
        use: params.get("with") === "code" ? "code" : "app",
        work: JOB_KINDS.find((k) => k === work) ?? "code",
    };
};

export const firstStepsPath = ({ step, use, work }: FirstStepsPlace): string => {
    const params = new URLSearchParams({ step });
    if (use === "code") params.set("with", use);
    if (work !== "code") params.set("work", work);
    return `${FIRST_STEPS_PATH}?${params.toString()}`;
};

/** Set once the pages are skipped or finished in this tab: "back" must not bring them up again. */
const LEFT_KEY = "genos-first-steps-left";

export const markFirstStepsLeft = (): void => sessionStorage.setItem(LEFT_KEY, "1");
export const forgetFirstStepsLeft = (): void => sessionStorage.removeItem(LEFT_KEY);
export const firstStepsWereLeft = (): boolean => sessionStorage.getItem(LEFT_KEY) === "1";
