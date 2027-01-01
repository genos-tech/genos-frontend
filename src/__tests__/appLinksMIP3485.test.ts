// @vitest-environment node
/**
 * MIP-3485: a link of genosai.dev to one chat, task or note, or an invitation to a team, opens the
 * installed phone app. iOS takes the list of such pages from
 * `/.well-known/apple-app-site-association`.
 */
import {
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSpaServer } from "../../scripts/serve-spa.mjs";
import { isOneItem } from "../services/notifications/openLinksInApp";

const FILE = resolve(__dirname, "../../public/.well-known/apple-app-site-association");

interface Details {
    appIDs: string[];
    components: { "/": string; exclude?: boolean }[];
}
const { applinks, webcredentials } = JSON.parse(readFileSync(FILE, "utf8")) as {
    applinks: { details: Details[] };
    webcredentials: { apps: string[] };
};
const details = applinks.details;

/** As Apple reads a pattern: `*` is any run of characters, `?` is one; the whole path must match. */
const matches = (pattern: string, path: string) => {
    const source = pattern
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".");
    return new RegExp(`^${source}$`).test(path);
};
const opensTheApp = (path: string) =>
    details.some((one) => one.components.some((c) => !c.exclude && matches(c["/"], path)));

const APPS = ["HN92WGGGN3.dev.genosai.app", "HN92WGGGN3.dev.genosai.app.dev"];
const MAC_APP = "HN92WGGGN3.dev.genosai.desktop";
const CHAT = "0f8b7c52-1a44-4f0e-9c5a-3f2d1b6e7a10";

describe("the pages that open the phone app", () => {
    it.each([
        `/workspace/chat/dm/${CHAT}`,
        `/workspace/chat/gm/${CHAT}/message/42`,
        `/workspace/chat/mdm/${CHAT}`,
        `/workspace/chat/pm/${CHAT}/thread/57/comment/9`,
        "/workspace/tasks/project/1/task/57",
        "/workspace/tasks/project/1/task/57/comment/9",
        "/workspace/notes/my/12",
        "/workspace/notes/shared/12",
        "/workspace/notes/team/12",
        "/workspace/notes/task/project/1/task/5/note/9",
        "/workspace/notes/task/project/1/note/9",
        `/workspace/notes/chat/gm/${CHAT}/thread/0/note/9`,
    ])("%s, one item as the web writes it", (path) => {
        expect(isOneItem(path, "", "")).toBe(true);
        expect(opensTheApp(path)).toBe(true);
    });

    // The app shows the team and joins it only by a tap (MIP-4020). In a browser, and for who has no
    // app, the page is as it was: the file says nothing to them.
    it("an invitation from its email, and no page under it", () => {
        expect(opensTheApp("/accept-invite")).toBe(true);
        expect(opensTheApp("/accept-invite/more")).toBe(false);
    });

    it.each([
        "/",
        "/plans",
        "/signin",
        "/oauth/app",
        // Only the sign-in window that the app opened may take the code (MIP-4112).
        "/oauth/app/return",
        "/oauth/success",
        "/jointeam",
        "/reset-password",
        // The pages the phone app itself shows in its web views.
        "/app/idle",
        "/app/workspace/notes/my/12",
        "/app/workspace/tasks/project/1/task/57",
        // Where a connected account and a payment come back to.
        "/workspace/settings",
        // No single item, or no screen for it in the app.
        "/workspace",
        "/workspace/chat",
        "/workspace/inbox",
        "/workspace/tasks",
        "/workspace/tasks/project/1",
        "/workspace/tasks/project/1/milestone/3",
        "/workspace/notes",
        "/workspace/notes/folder/3",
        "/workspace/genos",
    ])("%s stays in the browser", (path) => {
        expect(opensTheApp(path)).toBe(false);
    });

    it("names the phone app, its development build and the Mac app, of the one team", () => {
        expect(details.flatMap((one) => one.appIDs)).toEqual([...APPS, MAC_APP]);
    });

    // Not the invitation: the Mac app opens only pages of the workspace (`parseGenosLink` in
    // genos-desktop), so a link it was handed would open nothing. It stays in the browser.
    it("gives the Mac app the same pages (MIP-3503), except the invitation", () => {
        const [phone, desktop] = details;
        expect(desktop.components).toEqual(
            phone.components.filter((one) => one["/"] !== "/accept-invite")
        );
    });
});

describe("the apps that may use the passkeys and saved passwords of genosai.dev (MIP-3569)", () => {
    // Whoever is on this list can ask for a sign-in to Genos: our own apps, and nobody else. The
    // apps need it for the return over https of a sign-in (MIP-4061, MIP-4112).
    it("names our own apps and no other", () => {
        expect(webcredentials).toEqual({ apps: [...APPS, MAC_APP] });
    });
});

describe("how the file is served", () => {
    let dist: string;
    let server: Server;
    beforeAll(async () => {
        dist = mkdtempSync(join(tmpdir(), "genos-applinks-"));
        writeFileSync(join(dist, "index.html"), "<html><head></head><body></body></html>");
        mkdirSync(join(dist, ".well-known"));
        copyFileSync(FILE, join(dist, ".well-known", "apple-app-site-association"));
        server = createSpaServer(dist);
        await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    });
    afterAll(() => {
        server.close();
        rmSync(dist, { recursive: true, force: true });
    });

    it("answers JSON, without a redirect", async () => {
        const { port } = server.address() as AddressInfo;
        const res = await fetch(
            `http://127.0.0.1:${port}/.well-known/apple-app-site-association`,
            { redirect: "manual" }
        );
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
        expect(await res.json()).toEqual(JSON.parse(readFileSync(FILE, "utf8")));
    });
});
