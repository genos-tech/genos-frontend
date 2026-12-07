import { TagListProps } from "../../../types/tasks";

// Each project's whole tag list as the server last sent it, so a preview that is mounted again
// has its options without asking. Not `currentProject.projectTags`: some screens put another
// list there.
const seen = new Map<string, TagListProps[]>();

const key = (teamId: string, projectId: number) => `${teamId}:${projectId}`;

export const rememberProjectTags = (
    teamId: string,
    projectId: number,
    tags: TagListProps[]
): void => {
    seen.set(key(teamId, projectId), tags);
};

export const rememberedProjectTags = (
    teamId: string,
    projectId: number | null | undefined
): TagListProps[] => (projectId == null ? [] : (seen.get(key(teamId, projectId)) ?? []));
