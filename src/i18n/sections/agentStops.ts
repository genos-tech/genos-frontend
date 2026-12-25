import { agentStops } from "../locales/en/agentStops";
import { createSection } from "./createSection";

/** The assistant's stop messages: only the screens that show an answer carry the strings. */
export const withAgentStops = createSection("agentStops", agentStops);
