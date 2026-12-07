/**
 * Which cache session this tab is in. A team switch and a sign-out start a new one, so a
 * task-view load that was asked for before the wipe cannot write itself back after it.
 */
let session = 0;

export const currentTaskViewSession = (): number => session;

export const startNewTaskViewSession = (): void => {
    session += 1;
};
