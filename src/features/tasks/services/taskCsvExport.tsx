/**
 * "Export tasks as CSV" (MIP-2743): one click, one download.
 *
 * The server streams the file (`GET /task/export/`). There is no dialog: the shared toast says
 * the file is being made, then that it was downloaded, or why it was not.
 */
import { CircularProgress } from "@mui/joy";
import axios from "axios";

import { toast } from "../../../components/ui/feedback/toastStore";
import type { FullMessages } from "../../../i18n";
import { authApi } from "../../../services/api";

export type TaskCsvExportStrings = FullMessages["tasks"]["exportCsv"];

interface Options {
    accessToken: string | null;
    projectId: number;
    /** The prefix of the project's task ids, used to name the file. */
    projectCode?: string | null;
    strings: TaskCsvExportStrings;
}

// One export per project at a time: a second click keeps the toast of the first.
const running = new Set<number>();

const fileName = (code: string | null | undefined, now = new Date()): string => {
    const two = (n: number) => String(n).padStart(2, "0");
    const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    const safe = (code ?? "").replace(/[^A-Za-z0-9_-]/g, "") || "project";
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

export const exportTaskCsv = async ({
    accessToken,
    projectId,
    projectCode,
    strings,
}: Options): Promise<void> => {
    if (running.has(projectId)) return;
    running.add(projectId);
    const id = `task-csv-export-${projectId}`;
    toast.neutral(
        <>
            <CircularProgress size="sm" sx={{ "--CircularProgress-size": "16px", mr: 1 }} />
            {strings.preparing}
        </>,
        { id, duration: null }
    );
    try {
        const api = authApi(accessToken);
        if (!api) throw new Error("signed out");
        const response = await api.get<Blob>("/task/export/", {
            params: { project_id: projectId },
            responseType: "blob",
            suppressErrorToast: true,
        });
        save(fileName(projectCode), response.data);
        toast.success(strings.done, { id });
    } catch (error) {
        toast.error(why(error, strings), { id, duration: null });
    } finally {
        running.delete(projectId);
    }
};
