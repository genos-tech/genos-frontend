// Which tasks this browser's member dismissed the "add details" line on.

const keyFor = (userId: string) => `genos.taskBodyNudge.v1.${userId}`;
const KEPT = 500;

const read = (userId: string): number[] => {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(keyFor(userId)) ?? "[]");
        return Array.isArray(parsed) ? (parsed as number[]) : [];
    } catch {
        return [];
    }
};

export const isBodyNudgeDismissed = (userId: string, taskId: number): boolean =>
    read(userId).includes(taskId);

export const dismissBodyNudge = (userId: string, taskId: number): void => {
    try {
        const ids = [...read(userId).filter((id) => id !== taskId), taskId].slice(-KEPT);
        localStorage.setItem(keyFor(userId), JSON.stringify(ids));
    } catch {
        // Storage can be unavailable; the line then returns on the next visit.
    }
};
