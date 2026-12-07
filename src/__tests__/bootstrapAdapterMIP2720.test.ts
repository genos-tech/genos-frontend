import axios, { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BOOTSTRAP_TTL_MS, createBootstrapAdapter } from "../services/bootstrap/bootstrapAdapter";

const API = "http://api.test";
const PARTS = [
    { url: "/api/v2/user/me/", data: { from: "bootstrap" } },
    { url: "/api/v2/team/exist/?team_id=t1", data: { team: "t1" } },
    { url: "/api/v2/user/preferences/language/", data: { language: "ja" } },
];

const setup = (bootstrap: () => unknown = () => ({ parts: PARTS })) => {
    const sent: string[] = [];
    const real: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
        const url = axios.getUri(config).replace(API, "");
        sent.push(url);
        const data = url.startsWith("/api/v2/bootstrap/") ? bootstrap() : { from: "endpoint" };
        return { data, status: 200, statusText: "OK", headers: {}, config };
    };
    const api = axios.create({
        baseURL: `${API}/api/v2`,
        adapter: createBootstrapAdapter(real),
        headers: { Authorization: "Bearer a" },
    });
    return { api, sent };
};

describe("bootstrap adapter (MIP-2720)", () => {
    beforeEach(() => {
        localStorage.setItem("teamId", "t1");
    });
    afterEach(() => {
        localStorage.clear();
        vi.useRealTimers();
    });

    it("answers the first request of each part from one call", async () => {
        const { api, sent } = setup();
        const [me, team] = await Promise.all([
            api.get("/user/me/"),
            api.get("/team/exist/", { params: { team_id: "t1" } }),
        ]);
        expect(me.data).toEqual({ from: "bootstrap" });
        expect(team.data).toEqual({ team: "t1" });
        expect(sent).toEqual(["/api/v2/bootstrap/?team_id=t1"]);
        // Used once: the refresh path goes to the endpoint.
        expect((await api.get("/user/me/")).data).toEqual({ from: "endpoint" });
    });

    it("goes to the endpoint for another team, an uncovered path or no token", async () => {
        const { api, sent } = setup();
        await api.get("/team/exist/?team_id=t2");
        await api.get("/task/recent/");
        await api.get("/user/me/", { headers: { Authorization: "" } });
        expect(sent).toEqual([
            "/api/v2/bootstrap/?team_id=t1",
            "/api/v2/team/exist/?team_id=t2",
            "/api/v2/task/recent/",
            "/api/v2/user/me/",
        ]);
    });

    it("forgets what is left once anything is written", async () => {
        const { api } = setup();
        await api.get("/user/me/");
        await api.patch("/user/preferences/language/", { language: "fr" });
        expect((await api.get("/user/preferences/language/")).data).toEqual({ from: "endpoint" });
    });

    it.each(["/user/presence/heartbeat/", "/user/push-subscriptions/", "/task/recent/open/"])(
        "keeps its answers through the app's own write to %s",
        async (path) => {
            const { api } = setup();
            await api.get("/user/me/");
            await api.post(path, {});
            expect((await api.get("/user/preferences/language/")).data).toEqual({
                language: "ja",
            });
        }
    );

    it("answers a read that was already waiting when a write went out", async () => {
        const { api, sent } = setup();
        const waiting = api.get("/user/me/");
        const write = api.patch("/user/preferences/language/", { language: "fr" });
        expect((await waiting).data).toEqual({ from: "bootstrap" });
        await write;
        expect(sent.filter((url) => url === "/api/v2/user/me/")).toEqual([]);
    });

    it("never answers another account's request", async () => {
        const { api, sent } = setup();
        await api.get("/user/me/");
        const other = { headers: { Authorization: "Bearer b" } };
        expect((await api.get("/user/preferences/language/", other)).data).toEqual({
            from: "endpoint",
        });
        expect(sent).toHaveLength(2);
    });

    it("answers nothing after the first seconds", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const { api } = setup();
        await api.get("/user/me/");
        vi.setSystemTime(Date.now() + BOOTSTRAP_TTL_MS + 1);
        expect((await api.get("/user/preferences/language/")).data).toEqual({ from: "endpoint" });
    });

    it("falls back to every endpoint when the bootstrap fails (an older API)", async () => {
        const { api } = setup(() => {
            throw new Error("404");
        });
        expect((await api.get("/user/me/")).data).toEqual({ from: "endpoint" });
    });
});
