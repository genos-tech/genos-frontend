/**
 * The assistant's step list and card titles name a tool in words (MIP-3758). An unmapped name
 * falls back to the raw identifier, so each of these has a label in every locale.
 */
import { describe, expect, it } from "vitest";

import { getToolLabel } from "../features/agentQA/toolLabels";
import { enFull as en } from "../i18n/locales/en/full";

const CODES = ["en", "ja", "zh", "es", "fr", "hi", "ar"];
const TOOLS = [
    "comment_on_note",
    "edit_note_block",
    "get_genos_help",
    "get_timeline",
    "list_my_waiting_comments",
    "list_project_tags",
    "remove_task_delivery",
];
const load = async (code: string) => (await import(`../i18n/locales/${code}`))[code] as typeof en;

describe("tool labels", () => {
    it.each(CODES)("%s names each tool in words", async (code) => {
        const messages = await load(code);
        for (const tool of TOOLS) {
            const label = getToolLabel(tool, messages);
            expect(label, tool).not.toBe(tool);
            if (code !== "en") expect(label, tool).not.toBe(getToolLabel(tool, en));
        }
    });
});
