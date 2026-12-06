/**
 * A tiny stand-in for the API, for scripts/layout-check.mjs in CI (MIP-2871).
 *
 * CI has no backend, so the check opens the built app in a real Chrome and answers every request the
 * app makes to the API itself, from the request-interception hook of the browser: a few small
 * hand-written answers below (one person, one team, one project, two chats with two messages each)
 * and an empty `{}` for everything else. Nothing here is real data. When a screen of the app starts
 * reading a new shape, add it here, or the screen renders its empty state and the check sees less.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const FRIEND = "33333333-3333-4333-8333-333333333333";
const TEAM = "22222222-2222-4222-8222-222222222222";
const CH_DM = "44444444-4444-4444-8444-444444444441";
const CH_GM = "44444444-4444-4444-8444-444444444442";
const NOW = new Date().toISOString();

const user = (userId, userName) => ({
    userId,
    userName,
    userEmail: `${userName.toLowerCase()}@example.test`,
    avatarImgPath: null,
    isSystemUser: false,
});

const member = (userId, userName) => ({
    teamId: TEAM,
    teamName: "Mock Team",
    userId,
    userName,
    userEmail: `${userName.toLowerCase()}@example.test`,
    avatarImgPath: "",
    tsLastSeen: NOW,
    tsJoined: NOW,
});

const message = (channelId, seq, sender, text) => ({
    id: `55555555-5555-4555-8555-${String(seq).padStart(6, "0")}${channelId.slice(-6)}`,
    channelId,
    channelKind: channelId === CH_DM ? 1 : 2,
    sender,
    seq,
    body: [{ type: "paragraph", content: [{ type: "text", text, styles: {} }] }],
    bodyText: text,
    parentId: null,
    threadRootId: null,
    isThreadReply: false,
    replyCount: 0,
    reactions: [],
    mentions: [],
    attachments: [],
    metadata: {},
    taskId: null,
    displayId: null,
    taskStatus: null,
    editedAt: null,
    deletedAt: null,
    tsSent: NOW,
    tsUpdated: NOW,
});

const messagesOf = (channelId, other) => [
    message(
        channelId,
        1,
        user(other, other === FRIEND ? "Sam" : "Sam"),
        "Hello from the mock workspace"
    ),
    message(
        channelId,
        2,
        user(ME, "Mock"),
        "A second message, long enough to wrap onto a second line on a narrow phone screen"
    ),
];

const members = () => [
    {
        id: "66666666-6666-4666-8666-000000000001",
        userId: ME,
        role: "owner",
        tsJoined: NOW,
        user: user(ME, "Mock"),
    },
    {
        id: "66666666-6666-4666-8666-000000000002",
        userId: FRIEND,
        role: "member",
        tsJoined: NOW,
        user: user(FRIEND, "Sam"),
    },
];

const channel = (id, kind, title) => ({
    members: members(),
    id,
    kind,
    title,
    profileImageUrl: "",
    projectId: null,
    ownerId: ME,
    isPrivate: false,
    legacyChatId: null,
    latestMessage: messagesOf(id, FRIEND)[1],
    unreadCount: 1,
    tsCreated: NOW,
    tsUpdated: NOW,
});

const project = {
    projectId: 1,
    projectName: "Mock Project",
    projectCode: "MCK",
    projectTags: [],
    projectLabels: [],
    isPrivate: false,
    isJoined: true,
    archived: false,
};

/**
 * The answer for an endpoint with no fixture: empty in every shape the app's list readers look for
 * (a delta envelope with `data.<list>`, or the list at the top), so a screen shows its empty state
 * instead of throwing.
 */
const EMPTY = {
    server_time: NOW,
    force_full_reload: true,
    has_more: false,
    next_cursor: null,
    data: { items: [], members: [], tasks: [], notes: [], deletedUserIds: [] },
    items: [],
    members: [],
    notes: [],
    results: [],
};

/** Endpoints the app asked for that have no fixture, for the log of a run. */
export const unanswered = new Set();

/** [matcher, answer] in order; the first match wins. */
const ROUTES = [
    [
        /\/user\/signin\/$/,
        {
            username: "Mock",
            user_id: ME,
            email: "mock@example.test",
            access: "mock.access.token",
            message: "ok",
            profile_image_file_name: "",
            is_offline_forced: "false",
            custom_status: "",
            role: "member",
            current_location: "",
            about_me: "",
            ts_joined_at: NOW,
        },
    ],
    [
        /\/team\/getMyTeams\/$/,
        [
            {
                teamId: TEAM,
                teamName: "Mock Team",
                teamEmail: "team@example.test",
                teamOwnerId: ME,
            },
        ],
    ],
    [
        /\/team\/getTeamMembers\/$/,
        {
            server_time: NOW,
            force_full_reload: true,
            data: { members: [member(ME, "Mock"), member(FRIEND, "Sam")], deletedUserIds: [] },
        },
    ],
    [/\/project\/projects\/$/, [project]],
    [
        /\/api\/v3\/channels\/$/,
        {
            channels: [channel(CH_DM, 1, "Sam"), channel(CH_GM, 2, "Design review")],
            has_more: false,
            next_cursor: null,
        },
    ],
    [/\/api\/v3\/channels\/[^/]+\/members\/$/, () => ({ members: members() })],
    [
        /\/api\/v3\/channels\/[^/]+\/messages\/$/,
        (url) => ({
            server_time: NOW,
            force_full_reload: true,
            data: {
                messages: messagesOf(url.includes(CH_GM) ? CH_GM : CH_DM, FRIEND),
                deletes: [],
            },
        }),
    ],
    [
        /\/task\/getProjectTasks\/$/,
        {
            server_time: NOW,
            force_full_reload: true,
            data: { tasks: [], totalCount: 0, idSum: 0, statusCounts: {} },
        },
    ],
    [
        /\/note\/(favorite|recent)\/meta\/$/,
        { personalNotes: [], taskNotes: [], chatNotes: [], folders: [] },
    ],
    // The to-do lists answer a bare array.
    [/\/todo\/(groups|categories|schedules|reminders)\/$/, []],
    // The create-task form first asks the API for an empty task and gets its id.
    [/\/api\/v2\/task\/$/, { task: { task_id: 9001 } }],
    // The project's own lists (tags, custom fields, templates, ...) answer a bare array.
    [/\/project\/(tag|custom-fields|task-template|saved-task-filters|members|label)\/$/, []],
    // The other note lists answer a bare array.
    [/\/note\/(?!version)/, []],
    [/\/bootstrap\/$/, {}],
];

/**
 * Answer every request to the API origin from the fixtures, and let the rest (the built app on
 * `appOrigin`) through. Requests to the sockets host are refused: the app copes, and nothing
 * leaves the machine.
 */
export const installMock = async (page, { appOrigin, apiOrigins }) => {
    await page.setRequestInterception(true);
    page.on("request", (req) => {
        const url = req.url();
        if (url.startsWith(appOrigin) || url.startsWith("data:") || url.startsWith("blob:")) {
            return req.continue();
        }
        const cors = {
            "access-control-allow-origin": appOrigin,
            "access-control-allow-credentials": "true",
            "access-control-allow-headers":
                req.headers()["access-control-request-headers"] || "content-type",
            "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        };
        if (!apiOrigins.some((o) => url.startsWith(o))) {
            return req.abort("blockedbyclient");
        }
        if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: cors });
        const path = new URL(url).pathname;
        const hit = ROUTES.find(([re]) => re.test(path));
        const answer = hit ? (typeof hit[1] === "function" ? hit[1](url) : hit[1]) : EMPTY;
        if (!hit) unanswered.add(`${req.method()} ${path}`);
        return req.respond({
            status: 200,
            contentType: "application/json",
            headers: cors,
            body: JSON.stringify(answer),
        });
    });
};

export const MOCK = { ME, TEAM, CH_DM, CH_GM };
