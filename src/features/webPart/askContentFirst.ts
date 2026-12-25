/**
 * Asks for what a phone app screen draws as soon as its token is here (MIP-3743). Without this the
 * request goes out only after the workspace has started, one step after the other.
 *
 * A note, a description and the dashboard are asked for here, and the screen's own loader is given
 * that answer (`primeGet`): the address must be the loader's, or the answer is asked twice. A
 * project's rows are loaded by the workspace's own start, which the screen then joins.
 */
import { notesChannel } from "../../db/workers/channels";
import { accessTokenSessionKey } from "../../services/accessTokenExpiry";
import { primeGet } from "../../services/bootstrap/bootstrapAdapter";
import { loadProjectTasksAtBoot } from "../tasks/services/loadProjectTasks";
import { sinceForView } from "../today/briefingToday";
import type { WebPartAddress } from "./webPartAddress";

const NOTE_OF_PERSON = /^\/workspace\/notes\/(?:my|shared|team)\/([1-9]\d*)$/;
const NOTE_OF_OTHER = /^\/workspace\/notes\/(task|chat)\/(?:.*\/)?note\/([1-9]\d*)$/;
const PROJECT = /^\/workspace\/tasks\/project\/([1-9]\d*)(?:\/task\/([1-9]\d*))?$/;

/** The path of the read that draws `address`, or null when there is no single one. */
export const contentPath = (
    { address, view }: Pick<WebPartAddress, "address" | "view">,
    teamId: string,
    userId: string
): string | null => {
    const [path, query] = address.split("#")[0].split("?");
    const who = `team_id=${teamId}&user_id=${userId}`;
    const own = NOTE_OF_PERSON.exec(path);
    if (own) return `/note/personal/single/?${who}&note_id=${own[1]}`;
    const other = NOTE_OF_OTHER.exec(path);
    if (other) return `/note/${other[1]}/single/?${who}&note_id=${other[2]}`;
    const task = PROJECT.exec(path);
    if (view === "description" && task?.[2]) {
        return `/task/getTask/?team_id=${teamId}&project_id=${task[1]}&task_id=${task[2]}&attachments=meta`;
    }
    const tab = new URLSearchParams(query).get("view") ?? "today";
    if (view === "dashboard" && tab === "today") {
        const since = sinceForView(userId, teamId);
        const after = since ? `&since=${encodeURIComponent(since)}` : "";
        return `/briefing/today/?team_id=${teamId}${after}&suggested=later`;
    }
    return null;
};

/** An early read is only ahead of time: one that cannot start must not stop the sign-in. */
const ahead = (ask: () => void): void => {
    try {
        ask();
    } catch (error) {
        console.warn("[webPart] could not ask early:", error);
    }
};

/** Call once the token is here, with the team of the address. Nothing waits for it. */
export const askContentFirst = (
    target: Pick<WebPartAddress, "address" | "view">,
    teamId: string,
    token: string
): void =>
    ahead(() => {
        const userId = accessTokenSessionKey(token);
        if (!userId || userId === token) return;
        const path = contentPath(target, teamId, userId);
        if (!path) return;
        primeGet(path, token);
        // A note is opened through this worker, whose code is one more file to fetch.
        if (path.startsWith("/note/")) notesChannel.start();
    });

/** A project's board or page: its rows, once it is known who and which team. */
export const askProjectRowsFirst = (
    { address, view }: Pick<WebPartAddress, "address" | "view">,
    teamId: string,
    userId: string,
    token: string
): void =>
    ahead(() => {
        if (view !== "board" && view !== "project") return;
        const project = PROJECT.exec(address.split("#")[0].split("?")[0]);
        if (!project) return;
        const who = { teamId, userId } as Parameters<typeof loadProjectTasksAtBoot>[0];
        // The screen joins this load, and hears of a failure there.
        loadProjectTasksAtBoot(who, Number(project[1]), token).catch(() => {});
    });
