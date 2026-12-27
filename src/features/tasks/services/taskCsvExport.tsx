/**
 * "Export tasks as CSV" (MIP-2743): one click, one download.
 *
 * The server streams the file (`GET /task/export/`). There is no dialog: the shared toast says
 * the file is being made, then that it was downloaded, or why it was not.
 */
import axios from "axios";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { toast } from "../../../components/ui/feedback/toastStore";
import type { FullMessages } from "../../../i18n";
import { authApi } from "../../../services/api";

export type TaskCsvExportStrings = FullMessages["tasks"]["exportCsv"];

interface Options {
    accessToken: string | null;
    projectId: number;
    /** Names the file. */
    projectName?: string | null;
    strings: TaskCsvExportStrings;
}

// One export per project at a time: a second click keeps the toast of the first.
const running = new Set<number>();

const fileName = (project: string | null | undefined, now = new Date()): string => {
    const two = (n: number) => String(n).padStart(2, "0");
    const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    // What no file system takes in a name; every language's letters stay.
    const safe = (project ?? "").replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").trim() || "project";
    return `${safe}-tasks-${day}.csv`;
};

const save = (name: string, blob: Blob): void => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Give the click a tick to start the download before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const why = (error: unknown, strings: TaskCsvExportStrings): string => {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (status === 429) return strings.rateLimited;
    if (status === 403) return strings.forbidden;
    return strings.failed;
};

/**
 * Whether the project is shared from another team, whose people cannot export it. Asked of the
 * team's list too: the paths that open a project (chat, boot, the URL) do not all carry
 * `isExternal` on the open project.
 */
export const isSharedFromAnotherTeam = (
    open: { projectId: number; isExternal?: boolean } | null | undefined,
    teamProjects: readonly { projectId: number; isExternal?: boolean }[] | undefined
): boolean =>
    open?.isExternal === true ||
    teamProjects?.some((p) => p.projectId === open?.projectId && p.isExternal === true) === true;

export const exportTaskCsv = async ({
    accessToken,
    projectId,
    projectName,
    strings,
}: Options): Promise<void> => {
    const id = `task-csv-export-${projectId}`;
    // Shown again on a second click: the person may have closed the first message.
    toast.neutral(<Spinner caption={strings.preparing} />, { id, duration: null });
    if (running.has(projectId)) return;
    running.add(projectId);
    try {
        const api = authApi(accessToken);
        if (!api) throw new Error("signed out");
        const response = await api.get<Blob>("/task/export/", {
            params: { project_id: projectId },
            responseType: "blob",
            suppressErrorToast: true,
        });
        save(fileName(projectName), response.data);
        toast.success(strings.done, { id });
    } catch (error) {
        toast.error(why(error, strings), { id, duration: null });
    } finally {
        running.delete(projectId);
    }
};
