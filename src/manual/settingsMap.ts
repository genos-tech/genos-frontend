/**
 * The settings map (MIP-2320): one entry per Settings tab, and per row inside it, saying where
 * the setting lives, who can change it, on which plan, what it defaults to and which server
 * switch gates it. The user manual, the help tool and the guide notes read this; they never
 * keep their own copy of "where do I change X".
 *
 * It is the source of truth for guide ids:
 *  - `SettingsTabKey` is the one list of tabs; `SETTINGS_MAP` is `Record<SettingsTabKey, …>`, so
 *    `tsc -b` fails when a tab has no entry.
 *  - `SettingRow` takes a `SettingGuideId`, so a row whose id is not in this map is a type error.
 *  - `src/__tests__/settingsGuideMapMIP2320.test.tsx` renders every tab and fails on a rendered
 *    `data-guide-id` with no entry here, and on an entry that nothing renders.
 *
 * Labels are NOT stored here: `labelPath` points at the i18n string the tab already shows, so a
 * rename in the app cannot leave the manual behind. Source: audit note on MIP-2305, Appendix A.
 */

export type SettingsTabKey =
    | "general"
    | "planUsage"
    | "aiApps"
    | "aiCreditUsage"
    | "spotlight"
    | "chat"
    | "tasks"
    | "notifications"
    | "huddles"
    | "mentionGroups"
    | "customEmoji"
    | "shortcuts"
    | "security"
    | "account"
    | "integrations"
    | "developer";

type Who =
    | "self"
    | "teamOwner"
    | "manager"
    | "owner"
    | "anyMember"
    | "ownSchedules"
    | "readOnly"
    | "browser";

type Plan = "all" | "core+" | "pro+" | "perCap" | "whenCreditsOn";

export type GuideItem = {
    /** Who can change it. "manager" means owner or editor. */
    who: Who;
    plan: Plan;
    /** What a person sees before touching it, in words. */
    default: string;
    /** A server switch that gates it (a name in capitals), or null. */
    serverSwitch: string | null;
};

/** A row inside a tab. `name` is the manual's name for it (the app's own text is per-component). */
export type GuideRow = GuideItem & { name: string };

export type GuideTab = GuideItem & {
    /** Dotted path into the i18n strings of the label the tab shows. */
    labelPath: "security.tab" | `settings.tabs.${Exclude<SettingsTabKey, "security">}`;
    /** Rows inside the tab (rendered with `SettingRow`). The full id is `<tab>.<item>`. */
    items: Record<string, GuideRow>;
};

const SELF = { who: "self", plan: "all", serverSwitch: null } as const;

export const SETTINGS_MAP = {
    general: {
        ...SELF,
        labelPath: "settings.tabs.general",
        default: "Appearance, Language, Sidebar, Privacy & analytics",
        items: {
            theme: { name: "Theme (Light, Dark, System)", ...SELF, default: "System" },
            colorTheme: { name: "Color theme", ...SELF, default: "Purple" },
            density: { name: "Density", ...SELF, default: "Default" },
            language: { name: "Language", ...SELF, default: "Browser language" },
            sidebar: {
                name: "Sidebar sections",
                ...SELF,
                default: "Inbox, Chats, Tasks, Notes and To-Do all shown",
            },
            shareUsage: { name: "Share usage data", ...SELF, default: "Off until accepted" },
        },
    },
    planUsage: {
        ...SELF,
        labelPath: "settings.tabs.planUsage",
        default:
            "Plan, usage, upgrade, billing, team plan, credit packs, file storage used, plan comparison (incl. HTML page limits)",
        items: {},
    },
    aiApps: {
        ...SELF,
        labelPath: "settings.tabs.aiApps",
        default: "Connected apps, Connect your AI. Connecting needs Core and up",
        items: {},
    },
    aiCreditUsage: {
        ...SELF,
        plan: "whenCreditsOn",
        labelPath: "settings.tabs.aiCreditUsage",
        default: "Credits meter, by job, recent charges (read-only)",
        items: {},
    },
    spotlight: {
        ...SELF,
        labelPath: "settings.tabs.spotlight",
        default:
            "AI model, Genos answers, How much Genos writes, Schedules, What Genos remembers, Skills",
        items: {
            provider: {
                name: "AI model: Provider",
                ...SELF,
                plan: "perCap",
                default: "Gemini Flash",
            },
            effort: { name: "Effort", ...SELF, plan: "perCap", default: "Low" },
            model: { name: "AI model: Model", ...SELF, plan: "perCap", default: "Gemini Flash" },
            aiAnswers: {
                name: "Genos answers (Ask button)",
                ...SELF,
                default: "On (this device)",
            },
            webSearch: { name: "Web search", ...SELF, plan: "perCap", default: "Off" },
            contentLength: { name: "How much Genos writes", ...SELF, default: "Standard" },
            sharedAnswers: { name: "Let my answers help teammates", ...SELF, default: "Off" },
            noteActivity: { name: "Note my activity", ...SELF, default: "On" },
            scheduleMode: {
                name: "Schedules: Mode (plain or Scheduled job by Genos AI)",
                who: "ownSchedules",
                plan: "core+",
                default: "Plain: no AI, no credits",
                serverSwitch: "REPORT_AI_SENTENCES",
            },
            scheduleEffort: {
                name: "Schedules: AI effort",
                who: "ownSchedules",
                plan: "core+",
                default: "Low (Medium for Run a skill); shown only in AI mode",
                serverSwitch: null,
            },
            scheduleMessage: {
                name: "Schedules, Scheduled message: Message (sent as you in a group or project chat)",
                who: "ownSchedules",
                plan: "core+",
                default: "Empty",
                serverSwitch: null,
            },
            scheduleDeliver: {
                name: "Schedules: Send the report to",
                who: "ownSchedules",
                plan: "core+",
                default: "My Inbox",
                serverSwitch: null,
            },
            scheduleRunRightAway: {
                name: "Schedules, One time only: When to run it (a date and time, or Run right away)",
                who: "ownSchedules",
                plan: "core+",
                default: "At a date and time",
                serverSwitch: null,
            },
            scheduleDashboardSource: {
                name: "Schedules, Dashboard page: Made by (built-in page or a skill)",
                who: "ownSchedules",
                plan: "core+",
                default: "Built-in page",
                serverSwitch: null,
            },
            scheduleDashboardKind: {
                name: "Schedules, Dashboard page: Dashboard of (milestone, project or my progress)",
                who: "ownSchedules",
                plan: "core+",
                default: "Nothing chosen: pick one",
                serverSwitch: null,
            },
            scheduleDashboardPeriod: {
                name: "Schedules, Dashboard page: Period",
                who: "ownSchedules",
                plan: "core+",
                default: "Last month",
                serverSwitch: null,
            },
            scheduleDashboardFocus: {
                name: "Schedules, Dashboard page: Focus",
                who: "ownSchedules",
                plan: "core+",
                default: "Empty",
                serverSwitch: null,
            },
            scheduleDashboardSaveTo: {
                name: "Schedules, Dashboard page: Save to",
                who: "ownSchedules",
                plan: "core+",
                default: "My notes",
                serverSwitch: null,
            },
        },
    },
    chat: {
        ...SELF,
        labelPath: "settings.tabs.chat",
        default: "Message layout, Quick reactions, Message actions, Double-click",
        items: {
            messageLayout: { name: "Message layout", ...SELF, default: "Compact" },
            quickReactions: {
                name: "Quick reactions",
                ...SELF,
                default: "Thumbs up, eyes, check mark",
            },
            doubleClickTodo: { name: "Double-click adds to To-Do", ...SELF, default: "On" },
        },
    },
    tasks: {
        ...SELF,
        labelPath: "settings.tabs.tasks",
        default: "Quick task creation, Auto-close on PR merge, Google Calendar sync",
        items: {
            quickAddRequiredFields: {
                name: "Quick task creation: required fields",
                ...SELF,
                default: "Off",
            },
            autoCloseOnPrMerge: {
                name: "Close my tasks when their PR merges",
                ...SELF,
                default: "On",
            },
            autoSyncCalendar: {
                name: "Sync task due dates to Google Calendar",
                ...SELF,
                default: "Off",
            },
        },
    },
    notifications: {
        ...SELF,
        labelPath: "settings.tabs.notifications",
        default: "Master, Pause, browser permission, groups, email, mutes",
        items: {
            master: { name: "Web notifications (master switch)", ...SELF, default: "On" },
            quietHours: { name: "Pause and quiet hours", ...SELF, default: "Not paused" },
            linkedApp: { name: "Genos app on this computer", ...SELF, default: "Not linked" },
            openLinksInApp: {
                name: "Open Genos links in the app",
                ...SELF,
                default: "On once the browser is linked",
            },
            group: { name: "Notification groups", ...SELF, default: "On" },
            category: { name: "Notification categories", ...SELF, default: "On" },
            email: {
                name: "Email notifications",
                ...SELF,
                default: "On",
                serverSwitch: "EMAIL_NOTIFICATIONS_ENABLED",
            },
            emailCategory: {
                name: "Email categories",
                ...SELF,
                default:
                    "On for mentions, assignments, thread replies, task comments and inbox; Off for chats, reactions and finished background answers",
            },
            mutedChat: { name: "Muted chats", ...SELF, default: "Nothing muted" },
            mutedItem: { name: "Muted items", ...SELF, default: "Nothing muted" },
        },
    },
    huddles: {
        ...SELF,
        labelPath: "settings.tabs.huddles",
        default: "Joining, Microphone, camera and speaker, Ringing and notices",
        serverSwitch: "HUDDLES_ENABLED",
        items: {
            joinMicrophone: { name: "Join with your microphone on", ...SELF, default: "On" },
            joinCamera: { name: "Join with your camera on", ...SELF, default: "Off" },
            preview: { name: "Check before you join", ...SELF, default: "On" },
            noiseRemoval: { name: "Remove background noise", ...SELF, default: "On" },
            microphone: {
                name: "Microphone",
                ...SELF,
                who: "browser",
                default: "Computer's default",
            },
            camera: { name: "Camera", ...SELF, who: "browser", default: "Computer's default" },
            background: { name: "Background", ...SELF, who: "browser", default: "None" },
            videoQuality: {
                name: "Video quality",
                ...SELF,
                who: "browser",
                default: "Standard (720p)",
            },
            speaker: { name: "Speaker", ...SELF, who: "browser", default: "Computer's default" },
            ring: { name: "Ring for direct messages", ...SELF, default: "On" },
            ringSound: { name: "Ring sound", ...SELF, who: "browser", default: "Chime" },
            groupNotice: { name: "Notice of a group or channel huddle", ...SELF, default: "On" },
        },
    },
    mentionGroups: {
        who: "anyMember",
        plan: "all",
        serverSwitch: null,
        labelPath: "settings.tabs.mentionGroups",
        default: "Team @groups (name, description, members)",
        items: {
            membersPolicy: {
                name: "Who can change members",
                who: "owner",
                plan: "all",
                serverSwitch: "MENTION_GROUP_LINKS_ENABLED",
                default: "Anyone on the team",
            },
        },
    },
    customEmoji: {
        who: "anyMember",
        plan: "all",
        serverSwitch: null,
        labelPath: "settings.tabs.customEmoji",
        default: "Team emoji (any member adds; the uploader deletes)",
        items: {},
    },
    shortcuts: {
        ...SELF,
        labelPath: "settings.tabs.shortcuts",
        default: "Built-in keys (quick ask and the letter shortcuts can be changed)",
        items: {},
    },
    security: {
        ...SELF,
        labelPath: "security.tab",
        default: "Passkeys (none), signed-in phones, two-step verification (off)",
        items: {},
    },
    account: {
        ...SELF,
        labelPath: "settings.tabs.account",
        default: "Export, security activity, your teams, delete",
        items: {},
    },
    integrations: {
        ...SELF,
        labelPath: "settings.tabs.integrations",
        default:
            "Google, GitHub, repository access (hidden when integrations are off in the build)",
        serverSwitch: "GITHUB_APP_ENABLED",
        items: {},
    },
    developer: {
        ...SELF,
        labelPath: "settings.tabs.developer",
        default:
            "API keys, team keys, connected AI apps of the team, webhooks, Security log. Webhooks need Core and up; contents are role-gated",
        items: {},
    },
} as const satisfies Record<SettingsTabKey, GuideTab>;

type Map = typeof SETTINGS_MAP;

/** A tab id (`general`) or a row id (`general.theme`). */
export type SettingGuideId =
    | keyof Map
    | {
          [T in keyof Map]: `${T}.${Extract<keyof Map[T]["items"], string>}`;
      }[keyof Map];

/** Every id the map declares, tabs first. */
export const ALL_GUIDE_IDS: readonly string[] = (
    Object.keys(SETTINGS_MAP) as SettingsTabKey[]
).flatMap((tab) => [tab, ...Object.keys(SETTINGS_MAP[tab].items).map((item) => `${tab}.${item}`)]);
