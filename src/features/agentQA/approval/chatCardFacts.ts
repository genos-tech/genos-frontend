// What the server found out about a chat write, for its approval card (MIP-3519).
//
// The `chat` key of a pending approval (genos-api `agent/chat_write.py::_card`), read
// defensively: everything but `action` can be missing (a write that is no longer possible
// carries only `action`, `out_of_date` and its code), and a value of the wrong kind reads as
// missing.
// No `chat`, or an action this client does not know, is null: the card is then the plain one.
//
// No React in this file.

import { draftPreview } from "../../chat/appDrafts/draftText";
import { derivePreviewMediaKind } from "../../chat/utils/common";

export const CHAT_ACTIONS = ["send", "edit", "delete"] as const;
export type ChatAction = (typeof CHAT_ACTIONS)[number];

export type ChatType = "dm" | "gm" | "mdm" | "pm";

export interface ChatCardMessage {
    text?: string;
    blocks?: unknown[];
    files?: number;
    replyCount?: number;
    sentAt?: string;
}

export interface ChatCardFacts {
    action: ChatAction;
    chatType?: ChatType;
    chatName?: string;
    peopleCount?: number;
    thread?: { senderName?: string; text?: string };
    message?: ChatCardMessage;
    /** The new message exactly as it will be stored; absent for a delete. */
    blocks?: unknown[];
    notifies?: { count: number; names: string[] };
    mentionedNotInChat: string[];
    /** All of them; `mentionedNotInChat` names only the first few. An older server sends none. */
    mentionedNotInChatCount?: number;
    /** Why approving will be refused, in the server's English. */
    outOfDate?: string;
    /** The same reason as a code, for the app's own words. */
    outOfDateCode?: string;
}

type Raw = Record<string, unknown>;

const object = (v: unknown): Raw | undefined =>
    v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : undefined;
const string = (v: unknown): string | undefined =>
    typeof v === "string" && v.trim() ? v : undefined;
const count = (v: unknown): number | undefined =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined;
const list = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined);
const names = (v: unknown): string[] =>
    (list(v) ?? []).filter((n): n is string => typeof n === "string" && n !== "");

/** `target` without the keys that read as missing. */
const present = <T extends object>(target: T): T =>
    Object.fromEntries(Object.entries(target).filter(([, v]) => v !== undefined)) as T;

export const readChatCard = (value: unknown): ChatCardFacts | null => {
    const raw = object(value);
    const action = CHAT_ACTIONS.find((a) => a === raw?.action);
    if (!raw || !action) return null;

    const thread = object(raw.thread);
    const message = object(raw.message);
    const notifies = object(raw.notifies);
    const told = count(notifies?.count);

    return present<ChatCardFacts>({
        action,
        chatType: (["dm", "gm", "mdm", "pm"] as const).find((k) => k === raw.chat_type),
        chatName: string(raw.chat_name),
        peopleCount: count(raw.people_count),
        thread:
            thread &&
            present({ senderName: string(thread.sender_name), text: string(thread.text) }),
        message:
            message &&
            present<ChatCardMessage>({
                text: string(message.text),
                blocks: list(message.blocks),
                files: count(message.files),
                replyCount: count(message.reply_count),
                sentAt: string(message.sent_at),
            }),
        blocks: list(raw.blocks),
        notifies: told === undefined ? undefined : { count: told, names: names(notifies?.names) },
        mentionedNotInChat: names(raw.mentioned_not_in_chat),
        mentionedNotInChatCount: count(raw.mentioned_not_in_chat_count),
        outOfDate: string(raw.out_of_date),
        outOfDateCode: string(raw.out_of_date_code),
    });
};

const MEDIA = new Set(["image", "file", "video", "audio"]);

/** Attached files are counted by the card; a GIF from the picker is not one of them. */
const withoutMedia = (blocks: unknown[]): unknown[] =>
    blocks.flatMap((b) => {
        const block = object(b);
        if (!block) return [];
        if (derivePreviewMediaKind([block]) === "gif") {
            return [{ type: "paragraph", content: [{ type: "text", text: "GIF" }] }];
        }
        if (MEDIA.has(String(block.type))) return [];
        const children = list(block.children);
        return [children ? { ...block, children: withoutMedia(children) } : block];
    });

/**
 * A message as plain lines: every word of it, each link with its full address, mentions by
 * name. With files attached the card counts them instead of printing where they are kept.
 */
export const messageLines = (blocks: unknown[] | undefined, files = 0): string =>
    draftPreview(files > 0 && blocks ? withoutMedia(blocks) : blocks);

/** Who the blocks mention, people and groups, each once. */
export const mentionedIn = (blocks: unknown[] | undefined): string[] => {
    const found = new Set<string>();
    const walk = (nodes: unknown) => {
        for (const node of list(nodes) ?? []) {
            const raw = object(node);
            if (!raw) continue;
            const props = object(raw.props);
            const name =
                raw.type === "mention"
                    ? string(props?.userName)
                    : raw.type === "mentionGroup"
                      ? string(props?.groupName)
                      : undefined;
            if (name) found.add(`@${name}`);
            walk(raw.content);
            walk(raw.children);
        }
    };
    walk(blocks);
    return [...found];
};

/**
 * The app's words for why a chat write no longer holds (`out_of_date_code` on the card,
 * `error_code` on a refused approval); undefined for a code this client has no words for, which
 * leaves the server's sentence.
 */
export const refusalReason = (words: object, code: string | undefined): string | undefined =>
    code && Object.prototype.hasOwnProperty.call(words, code)
        ? (words as Record<string, string>)[code]
        : undefined;
