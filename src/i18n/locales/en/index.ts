import { admin } from "./admin";
import { agentApproval } from "./agentApproval";
import { agentSave } from "./agentSave";
import { app } from "./app";
import { calendar } from "./calendar";
import { chat } from "./chat";
import { common } from "./common";
import { history } from "./history";
import { integrations } from "./integrations";
import { layout } from "./layout";
import { noteAsk } from "./noteAsk";
import { notes } from "./notes";
import { security } from "./security";
import { services } from "./services";
import { settingsCore } from "./settingsCore";
import { sidebar } from "./sidebar";
import { spotlight } from "./spotlight";
import { taskAsk } from "./taskAsk";
import { tasksCore } from "./tasksCore";
import { threadAsk } from "./threadAsk";

// The catalog in the entry chunk. The other sections: `../../sections`.
// The whole English catalog, for tests and locale typing: `./full`.
export const en = {
    common,
    app,
    sidebar,
    layout,
    settings: settingsCore,
    security,
    chat,
    tasks: tasksCore,
    notes,
    integrations,
    spotlight,
    threadAsk,
    noteAsk,
    taskAsk,
    services,
    admin,
    agentApproval,
    agentSave,
    calendar,
    history,
} as const;
