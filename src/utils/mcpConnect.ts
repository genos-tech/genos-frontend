/**
 * Connecting an AI app (Claude, ChatGPT...) to Genos over MCP, the OAuth way.
 *
 * ONE place for what two surfaces both print: Settings → Developer → Connected apps
 * (the app) and the public `/developers` page. They are separate bundles with
 * separate chrome, so what they share is DATA, here, and the English sentences in
 * `i18n/locales/en/connectApp.ts`.
 *
 * The address is the API origin plus the MCP path, typed EXACTLY: no trailing slash
 * and no query string. It is also the `resource` the token is issued for, so the
 * app's own origin, a trailing slash, or a `?team_id=` (that one is the API-key
 * form: with OAuth the team is chosen on the consent page) all end in "signed in,
 * but refused" (genos-docs `operations/MCP_OAUTH_CLIENTS.md` §1). Never hard-code the
 * host: it is the deployment's own API origin.
 */

export const MCP_PATH = "/api/public/v1/mcp";

/**
 * The CORE endpoint (MIP-1594, MIP-1877): the tools for day-to-day work. It is what a
 * person is told to paste into Claude, and what the Genos Claude plugin connects. The full
 * `MCP_PATH` (every tool) stays valid and is what API-key scripts use.
 */
export const MCP_CORE_PATH = "/api/public/v1/mcp/core";

/**
 * The MCP address for an API origin. Whatever trails the origin (slashes, a query,
 * a fragment) is dropped, so the result never ends in "/" and never carries a query.
 * An empty origin gives "" (the caller hides the address rather than show a relative
 * one that would be pasted into an app and fail).
 */
export const mcpServerUrl = (apiOrigin: string | null | undefined): string => {
    const origin = (apiOrigin ?? "")
        .trim()
        .replace(/[?#].*$/, "")
        .replace(/\/+$/, "");
    return origin ? `${origin}${MCP_PATH}` : "";
};

/** The address to paste into an AI app: the core endpoint, typed exactly like `mcpServerUrl`. */
export const mcpCoreUrl = (apiOrigin: string | null | undefined): string => {
    const full = mcpServerUrl(apiOrigin);
    return full ? `${full.slice(0, -MCP_PATH.length)}${MCP_CORE_PATH}` : "";
};

/** The one-line Claude Code setup for OAuth: no `--header`, no key. */
export const claudeCodeAddCommand = (url: string): string =>
    `claude mcp add --transport http genos ${url}`;

/**
 * The public Genos Claude plugin (skills plus the same connector; its license is not
 * chosen yet). These are public GitHub addresses, so they live here in code,
 * never in an i18n catalog (connectAppLocales.test checks that).
 * `releases/latest/download` needs a published release (the first one is a manual step).
 */
export const PLUGIN_REPO_URL = "https://github.com/genos-tech/genos-claude-plugin";
export const PLUGIN_ZIP_URL = `${PLUGIN_REPO_URL}/releases/latest/download/genos-claude-plugin.zip`;
/**
 * Genos in Claude's connector directory (a Community connector, published 2026-12-14). A public
 * address, so it lives here in code, never in an i18n catalog (connectAppLocales.test checks that).
 */
export const CLAUDE_DIRECTORY_URL = "https://claude.ai/directory/connectors/genos";
/** Anthropic's page on what Claude Code is; it answers in the reader's language where it has one. */
export const CLAUDE_CODE_ABOUT_URL = "https://claude.com/product/claude-code";
/** Genos on Glama, a public directory of MCP servers. */
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/dev.genosai/genos";
/**
 * The Genos plugin in Claude's plugin directory (listed 2026-12-14, MIP-3265): the link the portal's
 * "Copy public link" gives. Shown in the claude.ai and Claude Desktop steps, as the way to get the
 * skills; the release zip above is the fallback. Claude Code steps keep our own marketplace.
 */
export const CLAUDE_PLUGIN_DIRECTORY_URL =
    "https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory";
/**
 * The two commands, typed in Claude Code in a terminal. Each is shown and copied by itself: pasted
 * together, Claude Code reads them as one command and neither runs (MIP-4262).
 */
export const PLUGIN_MARKETPLACE = "genos-tech/genos-claude-plugin";
export const PLUGIN_COMMANDS = [
    `/plugin marketplace add ${PLUGIN_MARKETPLACE}`,
    "/plugin install genos@genos",
] as const;
/**
 * The same plugin in the VS Code panel, which has no `/plugin` command (it answers "/plugin isn't
 * available in this environment."). `/plugins` opens a window: `PLUGIN_MARKETPLACE` is added under
 * Marketplaces, then genos is installed under Plugins (MIP-4297). `/mcp` and `/genos:setup` are the
 * same there.
 */
export const VS_CODE_PLUGINS_COMMAND = "/plugins";
/** Typed in a Claude Code chat after the plugin: sign in to Genos. */
export const CLAUDE_CODE_SIGN_IN_COMMAND = "/mcp";
/** Typed in a Claude Code chat after signing in: saves the Genos rules (after a yes). */
export const CLAUDE_CODE_SETUP_COMMAND = "/genos:setup";
