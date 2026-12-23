// The longest to-do title the server takes, one-off and repeating alike.
export const TODO_TITLE_MAX_LENGTH = 512;

/**
 * What an add field holds once `sent` has been saved. Whatever was typed
 * after it while the save was on its way stays.
 */
export const clearSentTitle = (current: string, sent: string): string =>
    current.startsWith(sent) ? current.slice(sent.length).trimStart() : current;
