// A project's working days changed in this browser (MIP-3182): `useProjectManagement` owns the
// project list and writes them into it, so open and later schedule views count in the new days.

export const WORKING_DAYS_EVENT = "projectWorkingDays";

export interface WorkingDaysDetail {
    projectId: number;
    workingDays: number[];
}

export const announceWorkingDays = (detail: WorkingDaysDetail): void => {
    window.dispatchEvent(new CustomEvent<WorkingDaysDetail>(WORKING_DAYS_EVENT, { detail }));
};
