/**
 * Settings → Developer → "Connect your AI" (MIP-2020): per-app steps, one personal
 * preference to copy, and a connection check.
 *
 * In-app only (the public /developers page keeps the shorter `connectApp.ts` text), so
 * unlike that file it is not shared with the marketing bundle. The address and the
 * commands are built in code (`utils/mcpConnect.ts`), never written here.
 *
 * Vendor menu names (Plugins, Customize, Connectors, Connect to Claude, Add custom connector,
 * Settings → Profile) are the other app's own labels and stay as that app shows them in every
 * locale. Main path for claude.ai: add Genos from Claude's connector directory (Community label,
 * link built in code); the custom connector address is the fallback.
 * ChatGPT's steps follow genos-docs `operations/MCP_OAUTH_CLIENTS.md` §3: the path is
 * documented by OpenAI but was never run against Genos, and the directory listing is
 * not published yet, so the text says so.
 */
export const connectAi = {
    title: "Connect your AI",
    intro: "No API key needed. Pick your app and follow its steps: you connect once, then you are done.",
    // The public quick start page, in a new tab.
    quickStartLink: "Quick start guide, with pictures",
    // The first steps (MIP-4187), offered until Claude has written a first record.
    startHere: "Connect Claude",
    startJob: "Give Claude a real job",
    // The connection check.
    statusNone: "Not connected yet. Pick your app below.",
    statusConnected: "Connected",
    statusActivity: "Agent activity seen {when}",
    statusNoActivity: "No agent activity seen yet. Ask your AI about your Genos tasks to try it.",
    // Free plan.
    // No-activity check (MIP-2022): one quiet line, with a link to these steps.
    quietLine:
        "Your AI app hasn't recorded anything in {days, plural, one {# day} other {# days}}.",
    quietAction: "Check the setup",
    freePlan: "The Genos connector needs the Core plan or above, and you are on Free.",
    // Tabs.
    tabsAria: "Choose your AI app",
    tabClaudeCode: "Claude Code",
    tabClaudeDesktop: "claude.ai & Desktop",
    tabChatgpt: "ChatGPT",
    // Claude Code.
    claudeCodeSteps: [
        "In Claude Code, in a terminal, run these two commands (if asked where to install, choose Install for you). Then run /mcp, sign in to Genos, and choose the team and what Claude may do. Genos may ask for your password again.",
        "Run /genos:setup, then start a new session. Setup checks the connection, saves the Genos rules to your memory file after your yes, and suggests an optional skill pack for your work.",
    ],
    claudeCodeAutoUpdate:
        "In a terminal, after installing the plugin, turn on auto-update once: /plugin → Marketplaces → genos → auto-update. If you do not see it, update Claude Code first.",
    claudeCodeCommandLabel: "Commands for Claude Code in a terminal",
    claudeCodeThen: "Press Enter, then paste the second command:",
    claudeCodeAloneLabel:
        "No plugin? Run this one command in your terminal instead, then run /mcp. It connects Genos without the skills.",
    // claude.ai and Claude Desktop.
    // MIP-2978: the key path, said where a person decides how to connect.
    keyNote:
        "Connecting with an API key instead? A key gives all Genos tools and the 3 commands the Genos server offers, but not the /genos: skills. Keys are for scripts, CI and agents with no browser. Never connect both: remove the key connection with claude mcp remove genos.",
    keyNoteLink: "Key or sign-in: the manual",
    claudeDirectoryLink: "Open Genos in the directory",
    // The fallback: for an organization that limits the directory, or a person who cannot find it.
    claudeDesktopFallback:
        "Can't find Genos, or does your organization limit the directory? Add it by address instead: open Plugins (or Customize, then Connectors), press Add, then Add custom connector, paste the address below, press Continue, then Add. Then sign in as in step 2.",
    claudeDesktopSteps: [
        "Open Genos in Claude's directory (a Community connector) and press Connect to Claude or Add, whichever the page shows.",
        "Sign in to Genos when Claude asks, choose the team and what Claude may do, then press Allow. That is all. Genos may ask for your password again first.",
    ],
    claudeDesktopAddressLabel: "Address for the custom connector",
    // ChatGPT.
    chatgptSteps: [
        "Genos is being listed in ChatGPT's directory. Once it is, add it from there.",
        "Until then, on a ChatGPT plan that allows custom MCP servers, add one: paste the address below and choose sign-in with OAuth.",
        "Sign in to Genos when ChatGPT asks, choose the team and what ChatGPT may do, then press Allow.",
    ],
    chatgptAddressLabel: "Address for the custom MCP server",
    chatgptNote:
        "Not tested end to end with ChatGPT yet. ChatGPT's menu names change: look for plugins or custom MCP servers.",
    // The optional one-line preference.
    prefTitle: "Optional: have your AI keep Genos up to date",
    prefIntro:
        "Paste this one line into your AI app once, and it keeps your tasks, decisions and progress in Genos without being asked in every chat.",
    prefLabel: "Preference to paste",
    prefText: "When I work, keep Genos up to date: tasks, decisions and progress.",
    prefCopyAria: "Copy the preference",
    prefWhereClaudeCode:
        "Claude Code: /genos:setup saves the full Genos rules to your memory file for you. To add only this line yourself, put it in your CLAUDE.md (the one in your home .claude folder applies to every project).",
    prefWhereClaudeDesktop:
        "claude.ai and Claude Desktop: paste it under Settings → Profile, in personal preferences.",
    prefWhereChatgpt:
        "ChatGPT: paste it into its custom instructions (Settings → Personalization).",
};
