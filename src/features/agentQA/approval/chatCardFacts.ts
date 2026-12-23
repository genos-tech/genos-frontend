// What the server found out about a chat write, for its approval card (MIP-3519).
//
// The `chat` key of a pending approval (genos-api `agent/chat_write.py::_card`), read
// defensively: everything but `action` can be missing (a write that is no longer possible
// carries only `action` and `out_of_date`), and a value of the wrong kind reads as missing.
// No `chat`, or an action this client does not know, is null: the card is then the plain one.
//
// No React in this file.

import { draftPreview } from "../../chat/appDrafts/draftText";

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
    /** Why approving will be refused. */
    outOfDate?: string;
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
        outOfDate: string(raw.out_of_date),
    });
};

const MEDIA = new Set(["image", "file", "video", "audio"]);

const withoutMedia = (blocks: unknown[]): unknown[] =>
    blocks
        .filter((b) => !MEDIA.has(String(object(b)?.type)))
        .map((b) => {
            const children = list(object(b)?.children);
            return children ? { ...(b as Raw), children: withoutMedia(children) } : b;
        });

/**
 * A message as plain lines: every word of it, each link with its full address, mentions by
 * name. With files attached the card counts them instead of printing where they are kept.
 */
export const messageLines = (blocks: unknown[] | undefined, files = 0): string =>
    draftPreview(files > 0 && blocks ? withoutMedia(blocks) : blocks);
