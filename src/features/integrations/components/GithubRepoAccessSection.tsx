import { useCallback, useEffect, useState } from "react";
import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { Alert, Box, Button, Card, Chip, Divider, IconButton, Stack, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { Clickable } from "../../../components/ui/Clickable";
import { DataState } from "../../../components/ui/feedback/DataState";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { useBusyAction } from "../../../hooks/common/useBusyAction";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../../i18n";
import {
    GithubAccessibleReposResponse,
    GithubRepoOwner,
    listAccessibleRepos,
} from "../services/github";
import { redirectToOAuthConnect } from "../services/oauth";

/**
 * "Repository access" — which GitHub accounts and organizations Genos can
 * currently reach, and how to add one that's missing.
 *
 * There is deliberately no repo PICKER here, because the integration
 * can't have one: it's a classic OAuth App holding the account-wide
 * `repo` scope, not a GitHub App with per-repo installation. The
 * consequences that actually matter to a user are:
 *
 *   - A repo created in their own account is reachable immediately —
 *     nothing to configure, which is why "I can't add repos later" is
 *     usually a false alarm for personal repos.
 *   - An ORGANIZATION's repos are reachable only once that org has
 *     granted the OAuth App access. That grant lives on GitHub, and for
 *     orgs with third-party application restrictions an owner has to
 *     approve the request.
 *
 * So this panel shows what's visible (an ungranted org is conspicuous by
 * its absence) and links to the two places that change it: GitHub's
 * per-application settings page, and a re-authorize round trip that
 * refreshes the token's grants.
 *
 * `appMode` (MIP-2090): the team's connection is the GitHub App, which DOES have a per-repo
 * selection, made on GitHub in the installation's settings. The panel then says so, points
 * `manage_url` there, and drops the re-authorize button (an installation change applies at once
 * and the App's token has no scopes to refresh).
 */
export const GithubRepoAccessSection = ({
    accessToken,
    appMode = false,
}: {
    accessToken: string;
    appMode?: boolean;
}) => {
    const { t } = useTranslation();
    const [data, setData] = useState<GithubAccessibleReposResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // The repo list request FAILED (MIP-1276); "GitHub isn't connected" is an
    // answer, not a failure, and an empty `owners` list is a real empty state.
    const [loadFailed, setLoadFailed] = useState(false);
    const reauthorize = useBusyAction();
    const [expandedOwner, setExpandedOwner] = useState<string | null>(null);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        setLoadFailed(false);
        const res = await listAccessibleRepos(getToken()!);
        setLoading(false);
        if (res === null) {
            // A refresh the user asked for that failed: say so instead of
            // leaving a list that may be out of date looking current.
            setData(null);
            setLoadFailed(true);
            return;
        }
        if (res === "github_not_connected") {
            setData(null);
            return;
        }
        setData(res);
    }, [getToken]);

    useEffect(() => {
        void load();
    }, [load, sessionKey]);

    // App connection (MIP-3419): each installed account has its own settings page; an account
    // with repos here but no installation, or an installation with no visible repos, still
    // gets a row, so every account the person belongs to says where to go next.
    const installationFor = (login: string) =>
        (data?.installations ?? []).find(
            (i) => i.account_login.toLowerCase() === login.toLowerCase()
        );
    const ownerLogins = new Set((data?.owners ?? []).map((o) => o.login.toLowerCase()));
    const emptyInstallations = (data?.installations ?? []).filter(
        (i) => !ownerLogins.has(i.account_login.toLowerCase())
    );

    // "Installed" + that installation's own settings page, or "Not installed" + a way to
    // install (an organization's non-owner is told who must act). Short text; the long
    // explanation is the tooltip, so it also works on touch.
    const accountAction = (login: string, isOrg: boolean, installUrl?: string) => {
        const inst = installationFor(login);
        const rp = t.integrations.github.repoAccess;
        if (inst) {
            return (
                <Stack alignItems="center" direction="row" spacing={0.5}>
                    <Chip color={inst.suspended ? "warning" : "success"} size="sm" variant="soft">
                        {rp.installed}
                    </Chip>
                    <AppTooltip size="sm" title={rp.installationSettings}>
                        <IconButton
                            aria-label={fmt(rp.installationSettingsFor, { account: login })}
                            component="a"
                            href={inst.manage_url}
                            rel="noreferrer"
                            size="sm"
                            target="_blank"
                            variant="plain"
                        >
                            <OpenInNewRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                    </AppTooltip>
                </Stack>
            );
        }
        return (
            <Stack alignItems="center" direction="row" spacing={0.5}>
                <Chip color="warning" size="sm" variant="soft">
                    {rp.notInstalled}
                </Chip>
                <AppTooltip size="sm" title={isOrg ? rp.askOrgOwner : rp.installOnGithub}>
                    <IconButton
                        aria-label={fmt(rp.installOnGithubFor, { account: login })}
                        component="a"
                        href={installUrl ?? data?.manage_url ?? undefined}
                        rel="noreferrer"
                        size="sm"
                        target="_blank"
                        variant="plain"
                    >
                        <OpenInNewRoundedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </AppTooltip>
            </Stack>
        );
    };

    const ownerIcon = (owner: GithubRepoOwner) =>
        owner.type === "Organization" ? (
            <ApartmentRoundedIcon sx={{ fontSize: 18, color: "primary.500" }} />
        ) : (
            <PersonRoundedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
        );

    return (
        <Card sx={{ p: 2 }} variant="outlined">
            <Stack spacing={1.5}>
                <Stack alignItems="center" direction="row" spacing={1}>
                    <FolderRoundedIcon sx={{ color: "primary.500" }} />
                    <Typography level="title-sm">
                        {t.integrations.github.repoAccess.title}
                    </Typography>
                    <Box sx={{ flex: 1 }} />
                    <AppTooltip size="sm" title={t.integrations.actions.refresh}>
                        <Button
                            disabled={loading}
                            size="sm"
                            startDecorator={<RefreshRoundedIcon />}
                            variant="plain"
                            onClick={() => void load()}
                        >
                            {t.integrations.actions.refresh}
                        </Button>
                    </AppTooltip>
                </Stack>

                <Typography level="body-xs" sx={{ color: "text.secondary" }}>
                    {appMode
                        ? t.integrations.github.repoAccess.descriptionApp
                        : t.integrations.github.repoAccess.description}
                </Typography>

                {error && <Alert color="danger">{error}</Alert>}

                <DataState
                    error={loadFailed}
                    loading={loading}
                    size="sm"
                    skeleton={<SkeletonRows count={3} />}
                    empty={{
                        body: t.integrations.github.repoAccess.empty,
                        "data-empty": "github-repo-access",
                    }}
                    errorState={{
                        title: t.integrations.github.repoAccess.loadFailed,
                        onRetry: () => void load(),
                        "data-error": "github-repo-access",
                    }}
                    hasData={
                        !loading &&
                        !!data &&
                        (data.owners.length > 0 || emptyInstallations.length > 0)
                    }
                >
                    {data && (data.owners.length > 0 || emptyInstallations.length > 0) && (
                        <Stack spacing={0.5}>
                            {data.owners.map((owner) => {
                                const isOpen = expandedOwner === owner.login;
                                const ownerRepos = data.repos.filter(
                                    (r) => r.owner === owner.login
                                );
                                return (
                                    <Box key={owner.login}>
                                        <Stack alignItems="center" direction="row" spacing={0.5}>
                                            <Clickable
                                                sx={{
                                                    flex: 1,
                                                    display: "flex",
                                                    alignItems: "center",
                                                    flexDirection: "row",
                                                    gap: 1,
                                                    py: 0.75,
                                                    px: 1,
                                                    borderRadius: "sm",
                                                    cursor: "pointer",
                                                    "&:hover": { bgcolor: "background.level1" },
                                                }}
                                                onActivate={() =>
                                                    setExpandedOwner(isOpen ? null : owner.login)
                                                }
                                            >
                                                {ownerIcon(owner)}
                                                <Typography
                                                    level="body-sm"
                                                    sx={{ fontWeight: 600 }}
                                                >
                                                    {owner.login}
                                                </Typography>
                                                {owner.type === "Organization" && (
                                                    <Chip color="primary" size="sm" variant="soft">
                                                        {t.integrations.github.repoAccess.org}
                                                    </Chip>
                                                )}
                                                <Box sx={{ flex: 1 }} />
                                                <Typography
                                                    level="body-xs"
                                                    sx={{ color: "text.tertiary" }}
                                                >
                                                    {fmt(
                                                        t.integrations.github.repoAccess.repoCount,
                                                        {
                                                            count: owner.repo_count,
                                                        }
                                                    )}
                                                </Typography>
                                                {isOpen ? (
                                                    <ExpandLessRoundedIcon sx={{ fontSize: 18 }} />
                                                ) : (
                                                    <ExpandMoreRoundedIcon sx={{ fontSize: 18 }} />
                                                )}
                                            </Clickable>
                                            {appMode &&
                                                accountAction(
                                                    owner.login,
                                                    owner.type === "Organization",
                                                    owner.install_url
                                                )}
                                        </Stack>
                                        {isOpen && (
                                            <Stack spacing={0.25} sx={{ pl: 4, pb: 0.75 }}>
                                                {ownerRepos.map((repo) => (
                                                    <Stack
                                                        key={repo.full_name}
                                                        alignItems="center"
                                                        direction="row"
                                                        spacing={0.75}
                                                    >
                                                        <Typography
                                                            component="a"
                                                            href={repo.html_url}
                                                            level="body-xs"
                                                            rel="noreferrer"
                                                            target="_blank"
                                                            sx={{
                                                                color: "text.secondary",
                                                                textDecoration: "none",
                                                                "&:hover": {
                                                                    textDecoration: "underline",
                                                                },
                                                            }}
                                                        >
                                                            {repo.name}
                                                        </Typography>
                                                        {repo.private && (
                                                            <LockRoundedIcon
                                                                sx={{
                                                                    fontSize: 12,
                                                                    color: "text.tertiary",
                                                                }}
                                                            />
                                                        )}
                                                    </Stack>
                                                ))}
                                            </Stack>
                                        )}
                                    </Box>
                                );
                            })}
                            {appMode &&
                                emptyInstallations.map((inst) => (
                                    <Stack
                                        key={inst.installation_id}
                                        alignItems="center"
                                        direction="row"
                                        spacing={0.5}
                                        sx={{ py: 0.75, px: 1 }}
                                    >
                                        {ownerIcon({
                                            login: inst.account_login,
                                            type: inst.account_type,
                                            repo_count: 0,
                                        })}
                                        <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                                            {inst.account_login}
                                        </Typography>
                                        <Box sx={{ flex: 1 }} />
                                        {accountAction(
                                            inst.account_login,
                                            inst.account_type === "Organization"
                                        )}
                                    </Stack>
                                ))}
                            {data.truncated && (
                                <Typography
                                    level="body-xs"
                                    sx={{ color: "text.tertiary", pt: 0.5, px: 1 }}
                                >
                                    {t.integrations.github.repoAccess.truncated}
                                </Typography>
                            )}
                        </Stack>
                    )}
                </DataState>

                <Divider />

                <Box>
                    <Typography level="body-xs" sx={{ color: "text.secondary", mb: 1 }}>
                        {appMode
                            ? t.integrations.github.repoAccess.missingOrgApp
                            : t.integrations.github.repoAccess.missingOrg}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                        {data?.manage_url && (
                            <Button
                                component="a"
                                endDecorator={<OpenInNewRoundedIcon />}
                                href={data.manage_url}
                                rel="noreferrer"
                                size="sm"
                                target="_blank"
                                variant="outlined"
                            >
                                {appMode
                                    ? t.integrations.github.repoAccess.installAnother
                                    : t.integrations.github.repoAccess.manage}
                            </Button>
                        )}
                        {!appMode && (
                            <Button
                                loading={reauthorize.busy}
                                size="sm"
                                variant="soft"
                                onClick={() => {
                                    void reauthorize.run(
                                        () =>
                                            redirectToOAuthConnect(
                                                "github",
                                                accessToken,
                                                undefined,
                                                setError
                                            ),
                                        (ok) => ok
                                    );
                                }}
                            >
                                {t.integrations.github.repoAccess.reauthorize}
                            </Button>
                        )}
                    </Stack>
                </Box>
            </Stack>
        </Card>
    );
};
