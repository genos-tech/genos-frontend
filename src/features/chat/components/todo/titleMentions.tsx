// `@` mentions and `#` hashtags inside a to-do TITLE.
//
// Same picker the agent surfaces use (Spotlight / ThreadAsk / NoteAsk):
// `useAgentMentionDraft` for trigger detection + keyboard state,
// `MentionSuggestionDropdown` for the menu, `MentionHighlightOverlay` for
// the live marker over resolved tokens. What's new here is the host — a
// single-line Joy `<Input>` rather than a textarea (hence the overlay's
// `singleLine` mode), and there are FOUR of them (add-item, the title
// editor, add-subitem, and the recurring-schedule title), so the wiring
// lives in one hook the way `useLinkifyPaste` does for paste-to-link.
//
// STORAGE: the title stays PLAIN TEXT — the picked token is spliced in as
// literal `@Name` / `#Title` characters, exactly like the `[label](url)`
// markdown that paste-to-link writes. There is no structured mention node
// (`ToDoItem.title` is a CharField) and nothing on the server reads it:
// `todo_views` stores the title verbatim, with no mention extraction, no
// Activity row, and no socket emit. So a mention here NOTIFIES NOBODY —
// it is a reference you can click, matching the BlockNote `#` hash
// mentions, which are likewise inert. Anything that should ping someone
// belongs in a chat message or the item's notes.
//
// READ MODE: because the title is plain text, a saved token is re-resolved
// at render time by matching it against the candidate pool
// (`resolveTitleMentions`) rather than read off a stored id. That means a
// renamed entity stops resolving — the token is then just the words the
// user typed, which is the honest outcome for plain-text storage. `#`
// chips carry a deep link where one can be built (see
// `AgentMentionCandidate.href`) and open it in the same preview modal a
// title URL does.

import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
} from "react";

import { mentionChipSx } from "../../../../components/editors/mentionHelpers";
import {
    CHAT_PALETTE,
    GROUP_PALETTE,
    MILESTONE_PALETTE,
    NOTE_PALETTE,
    PROJECT_PALETTE,
    TASK_PALETTE,
    TODO_PALETTE,
    USER_OTHER_PALETTE,
    USER_SELF_PALETTE,
    type MentionPalette,
} from "../../../../components/editors/mentionPalettes";
import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../components/ui/Clickable";
import { useHashMentionData } from "../../../../context/HashMentionDataContext";
import { useTranslation } from "../../../../i18n";
import { MentionHighlightOverlay } from "../../../agentQA/mentions/MentionHighlightOverlay";
import { MentionSuggestionDropdown } from "../../../agentQA/mentions/MentionSuggestionDropdown";
import { type AgentMentionCandidate, type AgentMentionRef } from "../../../agentQA/mentions/types";
import { type MentionTokenMatch } from "../../../agentQA/mentions/useAgentMentionDraft";
import { useAgentMentionSources } from "../../../agentQA/mentions/useAgentMentionSources";
import { TaskMentionHoverCard } from "../../../tasks/components/TaskMentionHoverCard";
import { displayIdEquals } from "../../../tasks/utils/taskDisplayId";
import { savedTaskIds, TodoMentionsContext } from "./titleMentionsHelpers";

/* ------------------------------------------------------------------ */
/* Candidate pool (built once per pane)                                */
/* ------------------------------------------------------------------ */

/** The coordinates `TaskMentionHoverCard` needs to preview a task. */
export interface TitleTaskCard {
    projectId: string;
    taskId: string;
    displayId: string;
    title: string;
}

export interface TodoMentionPool {
    members: AgentMentionCandidate[];
    entities: AgentMentionCandidate[];
    /** Every candidate's ref — what a saved title is matched against. */
    refs: AgentMentionRef[];
    /** `mentionKey(ref)` → internal deep-link, for clickable `#` chips. */
    hrefByKey: Map<string, string>;
    /**
     * `mentionKey(ref)` → hover-card coordinates, for `#task` chips only.
     *
     * Separate from `hrefByKey` because a hover card needs more than a
     * link: the display id and title it renders in its header, and a
     * `projectId` the `task` ref deliberately doesn't carry (see
     * `AgentMentionCandidate.projectId`). Present for exactly the tasks
     * `hrefByKey` covers — both need the project — so a chip never offers
     * a card it can't fill.
     */
    taskCardByKey: Map<string, TitleTaskCard>;
    refreshEntities: () => void;
    /** Tasks and milestones of EVERY project the person can reach, from the server task
     *  search (MIP-3424). The pool's own `entities` hold the open project's tasks only, so a
     *  field without this never offers another project's work. */
    searchTasks?: (query: string) => Promise<AgentMentionCandidate[]>;
}

/**
 * Builds the `@`/`#` candidate pool ONCE for the whole to-do pane.
 *
 * Deliberately a context rather than a prop: every category section
 * renders an "+ Add item" input and every row can open a title editor, so
 * a per-input `useAgentMentionSources()` would rebuild the entire pool
 * dozens of times over. Same reasoning as `HashMentionDataContext` itself,
 * and it reaches `ModalScheduledTodos` without threading a prop through
 * four layers.
 */
export const TodoMentionsProvider = ({ children }: { children: ReactNode }) => {
    const hash = useHashMentionData();
    // Tasks of every project, not just the open one: `#` asks the server search per
    // query (MIP-2002), so the pane never loads the team's task list.
    const sources = useAgentMentionSources();
    const refresh = hash.refresh;
    // Note/project metadata are fetched lazily on first demand, so without this a
    // SAVED `#Task` token in an existing title would render as plain text until
    // something else happened to pull them. Throttled app-wide, so one call per pane
    // mount is free.
    useEffect(() => {
        refresh();
    }, [refresh]);

    // A saved `#MIP-12` token (picked by id) names a task the open project may not
    // hold: resolve it by that id (one cached request each), not from a full list.
    const { lookupTask } = sources;
    const savedIds = useMemo(() => savedTaskIds(hash.todoGroups), [hash.todoGroups]);
    const [looked, setLooked] = useState<Map<string, AgentMentionCandidate>>(() => new Map());
    useEffect(() => {
        let live = true;
        for (const id of savedIds) {
            if (sources.entities.some((c) => displayIdEquals(id, c.subtitle))) continue;
            void lookupTask?.(id).then((c) => {
                if (!live || !c) return;
                setLooked((prev) => {
                    const key = id.toUpperCase();
                    if (prev.get(key)?.key === c.key) return prev;
                    return new Map(prev).set(key, c);
                });
            });
        }
        return () => {
            live = false;
        };
    }, [savedIds, lookupTask, sources.entities]);

    const value = useMemo<TodoMentionPool>(() => {
        const byId = [...looked.entries()].map(([id, c]) => ({
            ...c,
            ref: { ...c.ref, label: id },
        }));
        const all = [...sources.members, ...sources.entities, ...byId];
        const hrefByKey = new Map<string, string>();
        const taskCardByKey = new Map<string, TitleTaskCard>();
        for (const c of all) {
            if (c.href) hrefByKey.set(c.key, c.href);
            if (c.ref.kind === "task" && c.projectId != null) {
                taskCardByKey.set(c.key, {
                    projectId: String(c.projectId),
                    taskId: String(c.ref.taskId),
                    // `displayId || taskId`, the same fallback the
                    // BlockNote `#task` chip applies.
                    displayId: c.subtitle || String(c.ref.taskId),
                    title: c.ref.label,
                });
            }
        }
        return {
            members: sources.members,
            entities: sources.entities,
            refs: all.map((c) => c.ref),
            hrefByKey,
            taskCardByKey,
            refreshEntities: refresh,
            searchTasks: sources.searchTasks,
        };
    }, [sources.members, sources.entities, sources.searchTasks, looked, refresh]);

    return <TodoMentionPoolProvider pool={value}>{children}</TodoMentionPoolProvider>;
};

/** The bare context write, split out so a caller that already HAS a pool
 *  (tests, Storybook-style harnesses) can supply one without the app-wide
 *  mention datasets the provider above reads. */
export const TodoMentionPoolProvider = ({
    pool,
    children,
}: {
    pool: TodoMentionPool;
    children: ReactNode;
}) => <TodoMentionsContext.Provider value={pool}>{children}</TodoMentionsContext.Provider>;

export interface TodoTitleMentions {
    /** The menu is showing: there are matches AND the field has focus. */
    pickerOpen: boolean;
    suggestions: AgentMentionCandidate[];
    highlightIndex: number;
    highlightRanges: MentionTokenMatch[];
    onSelect: (c: AgentMentionCandidate) => void;
    /** Feed caret moves — call from onChange / onClick / onKeyUp. */
    syncCaret: () => void;
    /** Focus moved into / out of the field — wire to onFocus / onBlur. A
     *  field that lost focus (a click elsewhere) shows no menu. */
    onFocus: () => void;
    onBlur: () => void;
    /**
     * Returns TRUE when the picker consumed the key, in which case the
     * host must not act on it. Each title field owns different Enter /
     * Escape semantics (add vs commit vs close the modal), so the
     * decision stays with the host instead of being hardcoded here.
     */
    handleKeyDown: (e: KeyboardEvent<HTMLElement>) => boolean;
}

export interface UseTodoTitleMentionsArgs {
    inputRef: RefObject<HTMLInputElement | null>;
    value: string;
    setValue: (next: string) => void;
    /** False for a field that isn't currently mounted/open (the title
     *  editor, the sub-item adder) — skips all matching work. */
    enabled?: boolean;
}

/** Dropdown + live highlight for one title field. `anchorRef` must be a
 *  `position: relative` wrapper around the input — the menu positions off
 *  its rect and the overlay renders into it. */
export const TodoTitleMentionLayer = ({
    mentions,
    anchorRef,
    inputRef,
    value,
}: {
    mentions: TodoTitleMentions;
    anchorRef: RefObject<HTMLElement | null>;
    inputRef: RefObject<HTMLInputElement | null>;
    value: string;
}) => {
    const { t } = useTranslation();
    const [placement, setPlacement] = useState<"above" | "below">("below");

    // Flip the menu up for a field sitting low in the viewport (the
    // "+ Add item" input at the bottom of a long pane) — the dropdown
    // clamps itself to the space available, so anchoring below there would
    // squeeze it to a sliver. Measured only when the menu OPENS, so the
    // choice can't flicker while the user narrows the query.
    useLayoutEffect(() => {
        if (!mentions.pickerOpen) return;
        const el = anchorRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const spaceBelow = window.innerHeight - r.bottom;
        setPlacement(spaceBelow < 200 && r.top > spaceBelow ? "above" : "below");
    }, [mentions.pickerOpen, anchorRef]);

    return (
        <>
            {mentions.pickerOpen && (
                <MentionSuggestionDropdown
                    anchorRef={anchorRef}
                    ariaLabel={t.chat.todoPane.mentions.ariaLabel}
                    highlightIndex={mentions.highlightIndex}
                    placement={placement}
                    suggestions={mentions.suggestions}
                    onSelect={mentions.onSelect}
                />
            )}
            <MentionHighlightOverlay
                containerRef={anchorRef}
                elementRef={inputRef}
                ranges={mentions.highlightRanges}
                value={value}
                singleLine
            />
        </>
    );
};

/* ------------------------------------------------------------------ */
/* Read mode                                                           */
/* ------------------------------------------------------------------ */

export interface ResolvedTitleMention extends MentionTokenMatch {
    /** Absent for kinds with nowhere to go (`@user`, `@group`, `#todo`)
     *  and for entities whose coordinates were missing. */
    href?: string;
    /** Present only for a `#task` (or `#milestone`) whose project is
     *  known — the chip then previews the task on hover. */
    taskCard?: TitleTaskCard;
}

const paletteForRef = (ref: AgentMentionRef, myselfUserId: string | undefined): MentionPalette => {
    switch (ref.kind) {
        case "message":
            return CHAT_PALETTE;
        case "user":
            // Being mentioned yourself pops in a different colour, the
            // same signal the message-body chips use.
            return ref.userId === myselfUserId ? USER_SELF_PALETTE : USER_OTHER_PALETTE;
        case "group":
            return GROUP_PALETTE;
        case "task":
            return ref.isMilestone ? MILESTONE_PALETTE : TASK_PALETTE;
        case "note":
        case "skill": // never in a to-do title (no skills there): the note's disc if it were
            return NOTE_PALETTE;
        case "chat":
            return CHAT_PALETTE;
        case "project":
            return PROJECT_PALETTE;
        case "todo":
        case "calendar_event":
            return TODO_PALETTE;
    }
};

/** One resolved token drawn inside a to-do row's title. */
export const TitleMentionChip = ({
    mention,
    text,
    myselfUserId,
    isDark,
    onOpenHref,
}: {
    mention: ResolvedTitleMention;
    /** The literal token as typed, trigger char included. */
    text: string;
    myselfUserId?: string;
    isDark?: boolean;
    onOpenHref: (href: string) => void;
}) => {
    const palette = paletteForRef(mention.ref, myselfUserId);
    // The violet palettes resolve `text` to the brand var, which blends
    // into a dark surface — swap up the ramp, as the dropdown does.
    const color =
        isDark && palette.text.includes("--gp-brand-700")
            ? "var(--gp-brandalt-400)"
            : palette.text;
    const href = mention.href;

    const chip = (
        <Clickable
            as="span"
            sx={{
                ...mentionChipSx(palette),
                // Compact variant: a to-do row is one dense line of text,
                // so the message-body chip's padding would visibly grow
                // every row's height. Colour, hover and pill shape stay
                // shared with every other mention chip in the app.
                px: 0.5,
                py: 0,
                borderRadius: "6px",
                fontSize: "inherit",
                fontWeight: 600,
                color,
                cursor: href ? "pointer" : "default",
                ...(href ? null : { "&:hover": { backgroundColor: palette.bg } }),
            }}
            onActivate={
                href
                    ? (e) => {
                          // Don't also flip the row into edit mode.
                          e.stopPropagation();
                          onOpenHref(href);
                      }
                    : undefined
            }
        >
            {text}
        </Clickable>
    );

    // A `#task` chip previews the task on hover, with the same card and
    // the same 250ms delay as the `#task` chip in a chat message (see
    // `CreateHashTaskSpec`) — one hover behaviour for one kind of chip,
    // wherever it's written. Only tasks: no other mention kind has a
    // hover card to show.
    if (!mention.taskCard) return chip;
    return (
        <AppTooltip
            enterDelay={250}
            placement="top-start"
            surface="none"
            title={<TaskMentionHoverCard {...mention.taskCard} />}
        >
            {/* Plain <span> anchor: Joy's Tooltip clones its child and
                injects props (ref, hover handlers, a stray `component`) —
                landing them on the styled chip drops its styling, so
                anchor on a bare span and leave the chip inside alone. */}
            <span>{chip}</span>
        </AppTooltip>
    );
};
