import { calendarEventForm } from "../locales/en/calendarEventForm";
import { createSection } from "./createSection";

/** Added to `calendar`: the event form is fetched when asked for, and these go with it. */
export const withCalendarEventForm = createSection("calendar", calendarEventForm);
