// Settings → Account: leaving a team, data export, account deletion (GDPR).
//
// The team list sits here because deletion is account-wide: it erases the
// user everywhere, and someone who only wants out of ONE of their teams
// used to have no way to discover that from this screen. Leaving lived on
// a team's own profile modal, so the only visible exit next to "belongs to
// two teams" was the irreversible one. The list is the reversible answer,
// placed above deletion and named in its copy.
//
// Two deliberate UX rules, both because deletion is irreversible:
//   * the ownership blocker is shown BEFORE the user commits — the
//     server reports it on GET, so we never let someone type a
//     confirmation only to be refused;
//   * the confirm button stays disabled until the user types DELETE
//     AND (when the account has a password) supplies it. The server
//     enforces both independently — this is the courtesy, not the gate.

import { useEffect, useState } from "react";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import {
    Alert,
    Box,
    Button,
    Chip,
    Divider,
    FormControl,
    FormLabel,
    Input,
    Sheet,
    Stack,
    Typography,
} from "@mui/joy";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../context/authState";
import {
    AccountDeletionStatus,
    deleteAccount,
    downloadAccountExport,
    getAccountDeletionStatus,
} from "../../features/admin/services/accountLifecycle";
import { forgetTeam } from "../../features/admin/services/departedTeam";
import { leaveTeam } from "../../features/admin/services/leaveTeam";
import { loadMyTeams } from "../../features/admin/services/loadMyTeams";
import { AiConsentSetting } from "../../features/webPart/AiConsentSetting";
import { AppLegalLinks } from "../../features/webPart/AppLegalLinks";
import { inWebPart, tellApp } from "../../features/webPart/webPart";
import { useSignOut } from "../../hooks/common/useSignOut";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import { Team, UserProps } from "../../types/admin";
import { SkeletonRows, Spinner } from "../ui/feedback/Skeleton";
import { ModalLeaveConfirm } from "../ui/misc/ModalLeaveConfirm";
import { ConfirmDialog } from "../ui/modal/ConfirmDialog";
import { useRecentAuthPrompt } from "../ui/modal/RecentAuthDialog";
import { MySecurityActivity } from "./MySecurityActivity";

const CONFIRM_WORD = "DELETE";

/** A long team name takes more lines: one line would push the panel wider than a phone
 *  (MIP-4168). */
const WRAPPING_CHIP_SX = {
    maxWidth: "100%",
    py: 0.25,
    borderRadius: "sm",
    "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere" },
} as const;

type Props = {
    /** Absent when the modal is rendered without workspace context (the
     *  tab-rail test does this); the identifiers then come from
     *  localStorage, which the workspace bootstrap has already written. */
    myself?: UserProps;
    /** Close the surrounding Settings modal. Leaving the team you're
     *  currently in navigates away, and a modal left open over the
     *  team-picker would cover it. */
    onNavigateAway?: () => void;
};

export const AccountSettingsSection = ({ myself, onNavigateAway }: Props = {}) => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withSettings);
    const signOut = useSignOut();
    const navigate = useNavigate();
    const m = t.settings.account;

    const userId = myself?.userId || localStorage.getItem("userId") || "";
    const activeTeamId = myself?.teamId || localStorage.getItem("teamId") || "";

    const [status, setStatus] = useState<AccountDeletionStatus | null>(null);
    const [loading, setLoading] = useState(true);
    const { guard, dialog: recentAuthDialog } = useRecentAuthPrompt({
        description: m.exportConfirm,
    });
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [password, setPassword] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [teams, setTeams] = useState<Team[]>([]);
    const [teamsLoading, setTeamsLoading] = useState(true);
    const [leaveTarget, setLeaveTarget] = useState<Team | null>(null);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            if (!userId) {
                setTeamsLoading(false);
                return;
            }
            try {
                const loaded: Team[] = (await loadMyTeams(getToken(), userId)) ?? [];
                // Guest shells are teams the user only reaches through a
                // share or as a project guest — there is no membership to
                // give up, and the server refuses a leave. Listing them
                // would offer an exit that doesn't exist.
                if (!cancelled) setTeams(loaded.filter((team) => !team.isGuest));
            } catch {
                // Non-fatal: the section then shows the empty line, and
                // the per-team profile still has its own Leave button.
            } finally {
                if (!cancelled) setTeamsLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey, userId]);

    useEffect(() => {
        let cancelled = false;
        void getAccountDeletionStatus(getToken()).then((res) => {
            if (cancelled) return;
            setStatus(res);
            setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);

    const handleExport = async () => {
        setExporting(true);
        setExportError(false);
        const result = await guard(
            (recentAuthToken) => downloadAccountExport(getToken(), recentAuthToken),
            (r) => r.status === "recent_auth" && r.ask
        );
        setExporting(false);
        // Still "recent_auth": the person closed the window, which is no failure.
        if (result.status === "error") setExportError(true);
    };

    const handleLeave = async (team: Team) => {
        const ok = await leaveTeam(accessToken, team.teamId, userId);
        if (!ok) return false;
        setLeaveTarget(null);
        if (team.teamId === activeTeamId) {
            // Same exit as the team profile's own Leave: /jointeam reads
            // teamId/teamName fresh, so forgetting them is what forces a
            // clean re-entry instead of the workspace rendering a team
            // this user is no longer in.
            forgetTeam();
            // The phone app still has this team: it starts again from its sign-in (MIP-3500).
            if (inWebPart()) {
                tellApp({ type: "account-changed" });
                return true;
            }
            onNavigateAway?.();
            // The team page must not make someone who just left a workspace of their own.
            navigate("/jointeam", { state: { choose: true } });
            return true;
        }
        setTeams((prev) => prev.filter((entry) => entry.teamId !== team.teamId));
        return true;
    };

    const handleDelete = async () => {
        setDeleting(true);
        setDeleteError(null);
        const result = await deleteAccount(accessToken, password);
        setDeleting(false);
        if (result.status === "deleted") {
            // The account is gone; the session is already dead
            // server-side (is_active=false), so clear it locally.
            if (inWebPart()) tellApp({ type: "account-changed" });
            else await signOut();
            return;
        }
        if (result.status === "bad_password") setDeleteError(m.errorPassword);
        else if (result.status === "ownership_required") {
            setDeleteError(m.errorOwnership);
            setStatus((prev) =>
                prev ? { ...prev, canDelete: false, blockingTeams: result.teams } : prev
            );
            setConfirmOpen(false);
        } else if (result.status === "billing_cancel_failed") {
            setDeleteError(m.errorBillingCancel);
        } else setDeleteError(m.errorGeneric);
    };

    return (
        <Stack spacing={3}>
            {recentAuthDialog}
            {/* Export. The phone app has no place to put the file (MIP-3500). */}
            {!inWebPart() && (
                <>
                    <Box>
                        <Typography level="title-sm">{m.exportHeading}</Typography>
                        <Typography level="body-xs" sx={{ mt: 0.5, mb: 1.5 }}>
                            {m.exportDescription}
                        </Typography>
                        <Button
                            loading={exporting}
                            size="sm"
                            startDecorator={<DownloadRoundedIcon />}
                            variant="soft"
                            onClick={handleExport}
                        >
                            {m.exportButton}
                        </Button>
                        {exportError && (
                            <Alert color="danger" size="sm" sx={{ mt: 1.5 }}>
                                {m.errorGeneric}
                            </Alert>
                        )}
                    </Box>

                    <Divider />
                </>
            )}
            {/* Only the phone app's session is asked before AI is used (MIP-3489) */}
            {inWebPart() && <AiConsentSetting />}
            {inWebPart() && <AppLegalLinks />}

            {/* Their own sign-ins, exports and connected accounts (MIP-745) */}
            <MySecurityActivity />

            <Divider />

            {/* Teams — the reversible way out, deliberately above deletion */}
            <Box>
                <Typography level="title-sm">{m.teamsHeading}</Typography>
                <Typography level="body-xs" sx={{ mt: 0.5, mb: 1.5 }}>
                    {m.teamsDescription}
                </Typography>
                {teamsLoading ? (
                    <SkeletonRows count={2} />
                ) : teams.length === 0 ? (
                    <Typography level="body-xs" sx={{ opacity: 0.7 }}>
                        {m.teamsEmpty}
                    </Typography>
                ) : (
                    <Stack spacing={0.5}>
                        {teams.map((team) => {
                            // Owners are refused server-side, so the button
                            // is replaced by the reason rather than shown
                            // and then failing.
                            const isOwner = team.teamOwnerId === userId;
                            return (
                                <Sheet
                                    key={team.teamId}
                                    variant="soft"
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 1,
                                        flexWrap: "wrap",
                                        minHeight: 44,
                                        px: 1.5,
                                        py: 0.75,
                                        borderRadius: "md",
                                    }}
                                >
                                    <Typography
                                        level="body-sm"
                                        sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                                    >
                                        {team.teamName}
                                    </Typography>
                                    {team.teamId === activeTeamId && (
                                        <Chip color="primary" size="sm" variant="soft">
                                            {m.teamsCurrent}
                                        </Chip>
                                    )}
                                    <Box sx={{ flex: 1 }} />
                                    {isOwner ? (
                                        <Typography level="body-xs" sx={{ opacity: 0.7 }}>
                                            {m.teamsOwnerHint}
                                        </Typography>
                                    ) : (
                                        <Button
                                            color="danger"
                                            size="sm"
                                            startDecorator={<LogoutRoundedIcon />}
                                            variant="plain"
                                            onClick={() => setLeaveTarget(team)}
                                        >
                                            {t.common.actions.leave}
                                        </Button>
                                    )}
                                </Sheet>
                            );
                        })}
                    </Stack>
                )}
            </Box>

            <Divider />

            {/* Deletion */}
            <Box>
                <Typography level="title-sm" sx={{ color: "danger.500" }}>
                    {m.deleteHeading}
                </Typography>
                <Typography level="body-xs" sx={{ mt: 0.5, mb: 1.5 }}>
                    {m.deleteDescription}
                </Typography>

                {loading ? (
                    <Spinner />
                ) : (
                    <>
                        {status && !status.canDelete && (
                            <Alert color="warning" size="sm" sx={{ mb: 1.5 }}>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography level="body-sm">{m.ownershipBlocked}</Typography>
                                    <Stack
                                        direction="row"
                                        spacing={0.5}
                                        sx={{ mt: 1, flexWrap: "wrap" }}
                                    >
                                        {status.blockingTeams.map((team) => (
                                            <Chip
                                                key={team.teamId}
                                                size="sm"
                                                sx={WRAPPING_CHIP_SX}
                                                variant="outlined"
                                            >
                                                {team.teamName}
                                            </Chip>
                                        ))}
                                    </Stack>
                                </Box>
                            </Alert>
                        )}
                        <Button
                            color="danger"
                            disabled={!status?.canDelete}
                            size="sm"
                            startDecorator={<DeleteForeverRoundedIcon />}
                            variant="soft"
                            onClick={() => {
                                setPassword("");
                                setDeleteError(null);
                                setConfirmOpen(true);
                            }}
                        >
                            {m.deleteButton}
                        </Button>
                    </>
                )}
            </Box>

            <ModalLeaveConfirm
                description={t.common.leaveConfirm.teamDescription}
                entityName={leaveTarget?.teamName ?? ""}
                open={leaveTarget !== null}
                title={t.common.leaveConfirm.teamTitle}
                onCancel={() => setLeaveTarget(null)}
                onConfirm={() => (leaveTarget ? handleLeave(leaveTarget) : Promise.resolve(false))}
            />

            <ConfirmDialog
                busy={deleting}
                cancelLabel={m.cancel}
                confirmDisabled={!!status?.requiresPassword && password.length === 0}
                confirmLabel={m.confirmDeleteButton}
                confirmPhrase={CONFIRM_WORD}
                confirmPhraseLabel={m.confirmTypeLabel}
                description={m.confirmBody}
                error={deleteError}
                open={confirmOpen}
                title={m.confirmHeading}
                afterPhrase={
                    status?.requiresPassword && (
                        <FormControl sx={{ mt: 1.5 }}>
                            <FormLabel>{m.confirmPasswordLabel}</FormLabel>
                            <Input
                                autoComplete="current-password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </FormControl>
                    )
                }
                destructive
                onClose={() => setConfirmOpen(false)}
                onConfirm={handleDelete}
            >
                <Stack
                    component="ul"
                    spacing={0.5}
                    sx={{
                        pl: 2.5,
                        my: 0.5,
                        "& > li": { display: "list-item", listStyleType: "disc" },
                    }}
                >
                    <Typography component="li" level="body-xs">
                        {m.confirmBullet1}
                    </Typography>
                    <Typography component="li" level="body-xs">
                        {m.confirmBullet2}
                    </Typography>
                    <Typography component="li" level="body-xs">
                        {m.confirmBullet3}
                    </Typography>
                    {status?.endsPaidPlan && (
                        <Typography component="li" level="body-xs">
                            {m.confirmBulletPaidPlan}
                        </Typography>
                    )}
                </Stack>
            </ConfirmDialog>
        </Stack>
    );
};
