/** Completed to-dos older than this stop being offered by the `#` picker: a done chore from
 *  months ago is noise, but "did I finish X?" about something recent is a real question. */
const COMPLETED_TODO_WINDOW_DAYS = 14;

/** The oldest day (YYYY-MM-DD) whose completed to-dos the picker offers. */
export const completedTodoMentionCutoff = (now: Date = new Date()): string =>
    new Date(now.getTime() - COMPLETED_TODO_WINDOW_DAYS * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
