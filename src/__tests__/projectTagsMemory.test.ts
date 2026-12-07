import { describe, expect, it, vi } from "vitest";

import { loadProjectTags } from "../features/tasks/services/loadProjectTags";
import { rememberedProjectTags } from "../features/tasks/services/projectTagsMemory";
import { UserProps } from "../types/admin";

const get = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));

const me = { teamId: "t1" } as UserProps;

describe("the project tag list the server last sent", () => {
    it("is kept per team and project, and a bad answer does not replace it", async () => {
        expect(rememberedProjectTags("t1", 3)).toEqual([]);
        get.mockResolvedValueOnce({ data: [{ tagName: "bug" }] });
        await loadProjectTags(me, 3, "tok");
        get.mockResolvedValueOnce({ data: { error: "nope" } });
        await loadProjectTags(me, 3, "tok");

        expect(rememberedProjectTags("t1", 3)).toEqual([{ tagName: "bug" }]);
        expect(rememberedProjectTags("t1", 4)).toEqual([]);
        expect(rememberedProjectTags("t2", 3)).toEqual([]);
        expect(rememberedProjectTags("t1", undefined)).toEqual([]);
    });
});
