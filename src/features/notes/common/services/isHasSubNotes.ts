import axios from "axios";

/** The server keeps a note that still has sub-notes (409, MIP-4207), also ones this person's
 *  lists do not show. */
export const isHasSubNotes = (error: unknown): boolean =>
    axios.isAxiosError(error) &&
    error.response?.status === 409 &&
    (error.response.data as { code?: string } | undefined)?.code === "has_children";
