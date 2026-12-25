import { inWebPart, webPartView } from "./webPart";

/**
 * The phone app's screen that shows a task's or milestone's description and nothing else. What is
 * not shown there is neither drawn nor read: hiding it with CSS still built the whole task and the
 * project's list behind it, many seconds of work on a phone (MIP-3743).
 */
export const descriptionOnly = (): boolean => inWebPart() && webPartView() === "description";
