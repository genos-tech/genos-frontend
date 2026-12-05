import { TaskProps } from "../../../types/tasks";

// The `loadSpecificTask` answers that came out of IndexedDB without asking the server.
// Its own module so `revalidateCachedTask` works the same where a test mocks the loader.
export const servedFromCache = new WeakSet<TaskProps[]>();
