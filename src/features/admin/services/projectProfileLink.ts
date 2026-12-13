// Opening a project's profile from a view that does not hold what the profile needs (MIP-3201):
// the request goes through a window event to `ProjectProfileHost` at the App root, which has it.
// The host also says which projects it can open (those with a project chat), so a view offers
// the control only when pressing it does something.

import { useSyncExternalStore } from "react";

export interface ProjectProfileRequest {
    projectId: number;
    /** The layer of the view asking: the profile opens above it. */
    hostZIndex?: number;
    /** A row to scroll to and point out. */
    focusSection?: "workingDays";
}

const EVENT_NAME = "genos:open-project-profile";

export const requestProjectProfile = (request: ProjectProfileRequest): void => {
    window.dispatchEvent(new CustomEvent<ProjectProfileRequest>(EVENT_NAME, { detail: request }));
};

/** The listener (`ProjectProfileHost`). Returns the unsubscribe. */
export const onProjectProfileRequest = (
    handler: (request: ProjectProfileRequest) => void
): (() => void) => {
    const listener = (e: Event) => handler((e as CustomEvent<ProjectProfileRequest>).detail);
    window.addEventListener(EVENT_NAME, listener);
    return () => window.removeEventListener(EVENT_NAME, listener);
};

let openable: ReadonlySet<number> = new Set();
const subscribers = new Set<() => void>();

export const publishOpenableProjects = (projectIds: readonly number[]): void => {
    if (projectIds.length === openable.size && projectIds.every((id) => openable.has(id))) return;
    openable = new Set(projectIds);
    subscribers.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
    subscribers.add(notify);
    return () => {
        subscribers.delete(notify);
    };
};

export const useCanOpenProjectProfile = (projectId: number): boolean =>
    useSyncExternalStore(subscribe, () => openable.has(projectId));
