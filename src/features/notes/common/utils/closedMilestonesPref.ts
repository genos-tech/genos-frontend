/** Whether the Task Notes sidebar lists Closed / Rejected milestone folders (MIP-3422). Off by
 *  default; the choice stays on this device, and a blocked storage just means "off". */
const KEY = "notes.showClosedMilestones";

export const readShowClosedMilestones = (): boolean => {
    try {
        return localStorage.getItem(KEY) === "1";
    } catch {
        return false;
    }
};

export const writeShowClosedMilestones = (show: boolean): void => {
    try {
        if (show) localStorage.setItem(KEY, "1");
        else localStorage.removeItem(KEY);
    } catch {
        // Not remembered; this session still follows the click.
    }
};
