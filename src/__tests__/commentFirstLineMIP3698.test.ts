import { describe, expect, it } from "vitest";

import { commentFirstLine } from "../components/editors/sub/commentMentions";

// MIP-3698: a task reference reads as the task's display id in the feed and the unread list.

const paragraph = (...content: unknown[]) => [{ type: "paragraph", content, children: [] }];
const text = (value: string) => ({ type: "text", text: value, styles: {} });
const task = (props: Record<string, string>) => ({ type: "hashTask", props });

const reference = task({
    projectId: "1",
    taskId: "13",
    displayId: "MIP-12",
    title: "Renew the certificate",
    labelMode: "",
});

describe("commentFirstLine with # references", () => {
    it("holds a task's display id and not its title", () => {
        expect(commentFirstLine(paragraph(text("see "), reference, text(" ")))).toBe("see MIP-12");
    });

    it("takes the first block when it is only a task reference", () => {
        const body = [...paragraph(reference), ...paragraph(text("second line"))];
        expect(commentFirstLine(body)).toBe("MIP-12");
    });

    it("leaves out a task reference that has no display id", () => {
        const body = paragraph(
            text("see"),
            task({ taskId: "13", displayId: "", title: "Renew the certificate" })
        );
        expect(commentFirstLine(body)).toBe("see");
    });

    it("leaves out note, chat and project references", () => {
        const body = paragraph(
            text("see"),
            { type: "hashNote", props: { noteId: "4", title: "Plan" } },
            { type: "hashChat", props: { chatId: "5", chatName: "design" } },
            { type: "hashProject", props: { projectId: "1", projectName: "Launch" } }
        );
        expect(commentFirstLine(body)).toBe("see");
    });
});
