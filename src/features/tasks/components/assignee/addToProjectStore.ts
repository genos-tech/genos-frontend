/** The one question "add this person to the project?" that is open, if any. */
export type AddToProjectRequest = {
    projectId: number;
    projectName: string;
    person: { userId: string; userName: string };
    mayAdd: boolean;
    /** What the answer "yes" also does. Without it, the person is only added. */
    assign?: () => void;
    /** The stacking of what asked (a dialog over the task diagram, say). */
    hostZIndex?: number;
};

let current: AddToProjectRequest | null = null;
const listeners = new Set<() => void>();

export const askToAddToProject = (request: AddToProjectRequest | null) => {
    current = request;
    listeners.forEach((listener) => listener());
};
export const addToProjectRequest = () => current;
export const subscribeAddToProject = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};
