/**
 * "Connect an AI app" (the OAuth way of using Genos over MCP): the English sentences.
 *
 * A standalone file, not inside `settings.ts`, because two surfaces print it: the
 * Settings panel (`settings.connectedApps.connect`, all 7 locales) and the English-only
 * public `/developers` page, which imports this file directly (`lp/DevelopersPage.tsx`)
 * so the two cannot drift and the marketing bundle does not pull in the catalog.
 *
 * Every sentence says what genos-docs `operations/MCP_OAUTH_CLIENTS.md` and
 * `OAuthConsentPage` do. Vendor menu names (Plugins, Customize, Connectors, Connect to Claude,
 * Add custom connector, Add, Install, Upload plugin) are the ones Anthropic's connector and plugin
 * docs name (and the recorded claude.ai session for the custom path); they stay in English in every
 * locale. Main path:
 * Genos in Claude's directory (link built in code); the custom address is the fallback.
 */
export const connectApp = {
    title: "Connect an AI app",
    intro: "No API key needed. Connect once: add Genos to your app, sign in when it asks, then choose what the app may do.",
    urlLabel: "Address to paste into the app",
    copy: "Copy",
    copied: "Copied",
    copyAria: "Copy the address",
    copyFailed: "Couldn't copy automatically. The text is selected: copy it with your keyboard.",
    codeLabel: "Command to run",
    copyCommandAria: "Copy the command",
    claudeTitle: "claude.ai and Claude Desktop",
    claudeDirectoryLink: "Open Genos in the directory",
    // The fallback: for an organization that limits the directory, or a person who cannot find it.
    claudeFallback:
        "Can't find Genos, or does your organization limit the directory? Add it by address instead: open Plugins (or Customize, then Connectors), press Add, then Add custom connector. Paste the address above, press Continue, then Add. Then sign in as in step 2.",
    claudeSteps: [
        "Open Genos in Claude's directory (a Community connector) and press Connect to Claude or Add, whichever the page shows.",
        "Sign in to Genos when Claude asks, choose the team and what the app may do (read, make changes, and deleting, which starts unticked), then press Allow.",
    ],
    claudeCodeTitle: "Claude Code",
    claudeCodeSteps: [
        "In Claude Code, in a terminal, run the two plugin commands below (if asked where to install, choose Install for you). Then run /mcp, sign in to Genos, choose the team and what Claude may do, and press Allow.",
        "Run /genos:setup, then start a new session. Setup checks the connection and, after your yes, saves the Genos rules to your memory file.",
    ],
    // Under the two commands: the same plugin in the VS Code panel (MIP-4297). {command} is
    // `/plugins`; the name to add is shown under this sentence, built in code. "Marketplaces",
    // "Plugins", "genos (from genos)" and "Install for you" are the window's own words.
    claudeCodeVsCode:
        "In VS Code instead: type {command}, add this under Marketplaces, then under Plugins install genos (from genos) and choose Install for you.",
    claudeCodeNoPlugin:
        "No plugin? Run this command in your terminal instead, then run /mcp in Claude Code. It connects Genos without the skills.",
    claudeCodeNoBrowser:
        "No browser on that computer (SSH, a server)? /mcp shows a sign-in address. Open it on another computer, then paste back the full address your browser ends on, within a minute of pressing Allow.",
    chatgptTitle: "ChatGPT",
    chatgptBody: "Planned: Genos is being listed in ChatGPT's directory.",
    plan: "Connecting needs the Core plan or above. On Free, the approval page says it isn't on your plan.",
    revoke: "To disconnect an app, revoke it under Settings → Developer → Connected apps.",
    trap: "Paste the whole address, including the path at the end. Without it Claude says it signed in, then reports that Genos refused its request.",
    // The optional Genos plugin (MIP-1870). Its address and commands live in utils/mcpConnect.ts, never here.
    pluginTitle: "Optional in claude.ai and Claude Desktop: the Genos plugin",
    pluginIntro:
        "The plugin adds Genos skills you call by name, such as /genos:catchup. Claude Code gets it in the steps above. The connection works without it.",
    pluginCopyAria: "Copy the plugin commands",
    pluginDesktopLabel:
        "To get the /genos: skills, open the Genos plugin in Claude's directory and press Add or Install, whichever the page shows.",
    pluginDirectoryLink: "Open the Genos plugin in the directory",
    // The fallback: for an organization that limits the directory, or a person who cannot find it.
    pluginZipFallback:
        "Can't find it, or does your organization limit the directory? Download the zip instead, open Plugins (or Customize, then Plugins), press Add, then Upload plugin.",
    pluginRepoLink: "Plugin page on GitHub",
    pluginZipLink: "Download the zip",
    pluginNote: "The plugin needs the same plan as the connector: Core or above.",
    menuNote: "Menu names in other apps change: look for connectors, or custom MCP servers.",
};
