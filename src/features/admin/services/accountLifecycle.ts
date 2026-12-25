// Account erasure + export (GDPR). Thin wrappers over
// `/user/account/` and `/user/account/export/`; the real rules live
// server-side in `services/account_deletion.py` / `account_export.py`.

import { authApi } from "../../../services/api";
import { recentAuthAsk, type RecentAuthAsk } from "../../../services/recentAuth";

export interface BlockingTeam {
    teamId: string;
    teamName: string;
}

export interface AccountDeletionStatus {
    canDelete: boolean;
    /** OAuth-only accounts have no usable password, so the form must
     *  not demand one they can never satisfy. */
    requiresPassword: boolean;
    blockingTeams: BlockingTeam[];
    /** Deleting ends a paid plan: the person's own, or that of a team closing with them. */
    endsPaidPlan: boolean;
}

interface StatusWire {
    can_delete: boolean;
    requires_password: boolean;
    blocking_teams: BlockingTeam[];
    ends_paid_plan?: boolean;
}

export const getAccountDeletionStatus = async (
    accessToken: string | null
): Promise<AccountDeletionStatus | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.get<StatusWire>("/user/account/");
        return {
            canDelete: res.data.can_delete,
            requiresPassword: res.data.requires_password,
            blockingTeams: res.data.blocking_teams ?? [],
            endsPaidPlan: res.data.ends_paid_plan === true,
        };
    } catch {
        // Unknown state — the panel keeps the destructive action
        // disabled rather than guessing it's safe.
        return null;
    }
};

export type DeleteAccountResult =
    | { status: "deleted" }
    | { status: "ownership_required"; teams: BlockingTeam[] }
    | { status: "bad_password" }
    /** Stripe could not cancel the subscription, so nothing was deleted (MIP-2287). */
    | { status: "billing_cancel_failed" }
    | { status: "error" };

export const deleteAccount = async (
    accessToken: string | null,
    password: string
): Promise<DeleteAccountResult> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        // The backend requires the literal confirmation string; the UI's
        // typed confirmation is checked there too, not just here.
        await api.delete("/user/account/", {
            data: { confirm: "DELETE", ...(password ? { password } : {}) },
        });
        return { status: "deleted" };
    } catch (err: unknown) {
        const status = (err as { response?: { status?: number; data?: unknown } })?.response
            ?.status;
        if (status === 409) {
            const data = (err as { response?: { data?: { blocking_teams?: BlockingTeam[] } } })
                .response?.data;
            return { status: "ownership_required", teams: data?.blocking_teams ?? [] };
        }
        if (status === 403) return { status: "bad_password" };
        const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
        if (status === 503 && code === "subscription_cancel_failed") {
            return { status: "billing_cancel_failed" };
        }
        return { status: "error" };
    }
};

/** What a refused download asks for. The call wants a file, so its refusal arrives as one too. */
const refusalInBlob = async (error: unknown): Promise<RecentAuthAsk | null> => {
    const response = (error as { response?: { status?: number; data?: unknown } })?.response;
    if (!(response?.data instanceof Blob)) return null;
    try {
        const body = JSON.parse(await response.data.text()) as { code?: unknown };
        return recentAuthAsk(response.status, body.code);
    } catch {
        return null;
    }
};

export type AccountExportResult =
    | { status: "ok" }
    // The server wants the password (or a passkey) typed just now (MIP-3834).
    | { status: "recent_auth"; ask: RecentAuthAsk }
    | { status: "error" };

/** Download the export as a JSON file. */
export const downloadAccountExport = async (
    accessToken: string | null,
    recentAuthToken: string | undefined
): Promise<AccountExportResult> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        // Blob, not JSON: the server sets Content-Disposition and we
        // hand the bytes straight to a download without re-serializing
        // (which would risk mangling the note bodies).
        const res = await api.post(
            "/user/account/export/",
            { recent_auth_token: recentAuthToken },
            // The page answers a refusal itself: the password window, or its own error line.
            { responseType: "blob", suppressErrorToast: true }
        );
        const url = URL.createObjectURL(new Blob([res.data], { type: "application/json" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `genos-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        return { status: "ok" };
    } catch (error) {
        const ask = await refusalInBlob(error);
        return ask ? { status: "recent_auth", ask } : { status: "error" };
    }
};
