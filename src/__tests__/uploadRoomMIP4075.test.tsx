/**
 * A storage limit per person (MIP-4075): how much is left in Settings, the number on the plans page,
 * and one clear sentence when a file does not fit, whichever way it was sent.
 */

import { act, render, renderHook, screen } from "@testing-library/react";
import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlanUsageSection } from "../components/layout/settings/PlanUsageSection";
import { toast } from "../components/ui/feedback/toastStore";
import { useImageUpload } from "../components/ui/feedback/useImageUpload";
import { planMatrixGroups } from "../features/billing/planMatrix";
import {
    dropRefusedBlock,
    refusedUpload,
    wasRefusedFile,
} from "../features/safety/filterLine/uploadRefusals";
import { uploadTaskAttachments } from "../features/tasks/services/uploadTaskAttachments";
import { I18nProvider } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";
import { attachRefusalToasts, authApi } from "../services/api";
import type { PlanTier } from "../services/billingApi";
import { subscribeRequestErrors } from "../services/requestErrorNotifier";
import { isNoRoom, uploadRoomKind, withNoRoom } from "../services/uploadRoom";
import { noRoomError, uploadRoomText } from "../services/uploadRoomText";
import payload from "./fixtures/plansPayloadTierPlanV2.json";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../services/billingApi", () => ({
    fetchBillingConfig: vi.fn(async () => null),
    fetchBillingSubscription: vi.fn(async () => null),
    openBillingPortal: vi.fn(),
    startCheckout: vi.fn(),
}));
const fetchAgentFeatures = vi.fn();
vi.mock("../services/agentApi", async (original) => ({
    ...(await original<typeof import("../services/agentApi")>()),
    fetchAgentFeatures: (...a: unknown[]) => fetchAgentFeatures(...a),
}));

const MB = 1024 ** 2;
const overTotal = {
    error: "This file doesn't fit.",
    limit_reached: true,
    category: "upload_storage",
    used_bytes: 500 * MB,
    limit_bytes: 500 * MB,
};
const lately = { ...overTotal, category: "upload_storage_deleted" };
const diskFull = { error: "Genos can't take new files right now.", code: "storage_full" };
const words = en.app.snackbar;

let heard: string[] = [];
let stop = () => {};
beforeEach(() => {
    heard = [];
    stop = subscribeRequestErrors((kind) => heard.push(kind));
    // Past the window in which the same toast is not shown twice.
    vi.spyOn(Date, "now").mockReturnValue((clock += 60_000));
});
let clock = 1_800_000_000_000;
afterEach(() => {
    stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("why an upload was refused", () => {
    it("tells the three reasons apart, and leaves every other answer alone", () => {
        expect(uploadRoomKind(overTotal)).toBe("uploadStorageFull");
        expect(uploadRoomKind(lately)).toBe("uploadStorageDeleted");
        expect(uploadRoomKind(diskFull)).toBe("uploadsPaused");
        expect(uploadRoomKind({ limit_reached: true, category: "upload_size" })).toBeNull();
        for (const other of [null, undefined, "<html>", 5, []]) {
            expect(uploadRoomKind(other)).toBeNull();
        }
        expect(uploadRoomText(overTotal)).toBe(words.uploadStorageFull);
        expect(uploadRoomText({})).toBeNull();
    });

    it.each([
        [413, overTotal, "uploadStorageFull"],
        [413, lately, "uploadStorageDeleted"],
        [507, diskFull, "uploadsPaused"],
        [413, { limit_reached: true, category: "upload_size" }, "limitReached"],
        [500, {}, "serverError"],
    ])("a %i through axios says it once", async (status, data, kind) => {
        const api = authApi("tok");
        const adapter = async (config: InternalAxiosRequestConfig) => {
            const response = { status, data, config, headers: {} } as AxiosResponse;
            throw new AxiosError("refused", "ERR", config, null, response);
        };
        await expect(api?.post("/x/", {}, { adapter })).rejects.toSatisfy(axios.isAxiosError);
        expect(heard).toEqual([kind]);
    });

    it.each([
        [413, overTotal, ["uploadStorageFull"]],
        [507, diskFull, ["uploadsPaused"]],
        [413, { limit_reached: true, category: "upload_size" }, []],
    ])(
        "a %i in a chat, which has a client of its own, says it too",
        async (status, data, kinds) => {
            const api = attachRefusalToasts(axios.create());
            const adapter = async (config: InternalAxiosRequestConfig) => {
                const response = { status, data, config, headers: {} } as AxiosResponse;
                throw new AxiosError("refused", "ERR", config, null, response);
            };
            await expect(api.post("/x/", {}, { adapter })).rejects.toSatisfy(axios.isAxiosError);
            expect(heard).toEqual(kinds);
        }
    );

    it("a note's or a task text's upload says it, and the file is not sent again", () => {
        const file = new File(["x"], "a.png");
        expect(refusedUpload(overTotal, file, "a.png")).toBeInstanceOf(Error);
        expect(heard).toEqual(["uploadStorageFull"]);
        expect(wasRefusedFile(file)).toBe(true);
    });

    it("leaves no empty block behind, in a note or a task's text", async () => {
        const remove = vi.fn();
        const file = new File(["x"], "a.png");
        const upload = dropRefusedBlock(async () => {
            throw refusedUpload(diskFull, file, "a.png");
        }, remove);
        await expect(upload(file, "block-1")).rejects.toThrow();
        expect(remove).toHaveBeenCalledWith("block-1");
    });

    it("a chat's own error still says there was no room", () => {
        expect(isNoRoom(withNoRoom(new Error("x"), overTotal))).toBe(true);
        expect(isNoRoom(withNoRoom(new Error("x"), { category: "upload_size" }))).toBe(false);
        expect(isNoRoom(null)).toBe(false);
    });

    it.each([
        ["why", () => noRoomError(overTotal), words.uploadStorageFull],
        ["the usual line", () => new Error("x"), en.common.feedback.imageUploadFailed],
    ])("a profile picture that is refused gets %s", async (_name, error, text) => {
        const said = vi.spyOn(toast, "error").mockReturnValue(undefined as never);
        const { result } = renderHook(
            () =>
                useImageUpload(async () => {
                    throw error();
                }),
            { wrapper: I18nProvider }
        );
        const input = { files: [new File(["x"], "me.png")], value: "me.png" };
        await act(() => result.current.onFileChange({ target: input } as never));
        expect(said).toHaveBeenCalledWith(text);
    });

    it("a task keeps the files that fit", async () => {
        const answers = [
            { ok: false, status: 413, json: async () => overTotal },
            { ok: true, status: 201, json: async () => ({ attachment_id: 2 }) },
        ];
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => answers.shift())
        );
        const files = ["big.zip", "small.txt"].map((name, i) => ({
            attachment_id: -1 - i,
            file: new File(["x"], name),
            name,
            type: "",
        }));
        const kept = await uploadTaskAttachments(1, files as never, "tok");
        expect(kept).toEqual([{ attachment_id: 2 }]);
        expect(heard).toEqual(["uploadStorageFull"]);
    });
});

describe("Settings → Plan & Usage", () => {
    const show = async (extra: object) => {
        fetchAgentFeatures.mockResolvedValue({
            tier: "free",
            llm_ask: { used: 0, limit: 10 },
            web_search: { used: 0, limit: 10 },
            ...extra,
        });
        render(
            <I18nProvider>
                <PlanUsageSection />
            </I18nProvider>
        );
        await screen.findByText(en.settings.planUsage.maxFileSize);
    };
    const label = en.settings.planUsage.fileStorage;

    it("shows how much file storage is left", async () => {
        await show({ upload_storage: { used_bytes: 125 * MB, limit_bytes: 500 * MB } });
        expect(screen.getByText(label)).toBeInTheDocument();
        const text = screen.getByText(/of 500\sMB left/);
        expect(text.textContent?.replace(/\u00a0/g, " ")).toBe(
            "375 MB of 500 MB left · 125 MB used"
        );
        const bars = screen
            .getAllByRole("progressbar")
            .map((b) => b.getAttribute("aria-valuenow"));
        expect(bars).toContain("75");
    });

    it("never says less than nothing is left", async () => {
        await show({ upload_storage: { used_bytes: 900 * MB, limit_bytes: 500 * MB } });
        const text = screen.getByText(/of 500\sMB left/);
        expect(text.textContent?.replace(/\u00a0/g, " ")).toBe(
            "0 KB of 500 MB left · 900 MB used"
        );
    });

    it.each([
        ["an older server", {}],
        ["a plan with no limit", { upload_storage: { used_bytes: 5, limit_bytes: null } }],
    ])("has no row for %s", async (_name, extra) => {
        await show(extra);
        expect(screen.queryByText(label)).toBeNull();
    });
});

describe("the plans page", () => {
    const tiers = payload.tiers.map((t) => ({ ...t, price: null })) as unknown as PlanTier[];
    const row = (of: PlanTier[]) =>
        planMatrixGroups(of, en.settings.planUsage, "en")
            .flatMap((g) => g.rows)
            .find((r) => r.key === "file-storage");

    it("shows the number of each plan", () => {
        const cells = row(tiers)?.cells.map((c) => c.label);
        expect(cells).toEqual(["500 MB", "5 GB", "10 GB", "20 GB", "20 GB"]);
        expect(row(tiers)?.hint).toBe("Per person");
    });

    it("has no row on an older server", () => {
        const older = tiers.map((t) => {
            const { upload_total_mb: _gone, ...limits } = t.limits;
            return { ...t, limits };
        }) as PlanTier[];
        expect(row(older)).toBeUndefined();
    });
});
