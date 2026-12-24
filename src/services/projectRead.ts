/**
 * For a read the app makes on its own about a project (and the background record of an opened
 * task): a person may hold a task of a project they are not on, and the server then answers 403,
 * or 404 as if there were no such project. Every other failure is still reported.
 */
export const PROJECT_READ = { quietStatuses: [403, 404] } as const;
