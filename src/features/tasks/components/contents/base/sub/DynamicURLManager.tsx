import { useEffect, useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import LinkIcon from "@mui/icons-material/Link";
import { Box, Button, IconButton, Input, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import SvgIcon from "@mui/joy/SvgIcon";

import { AppTooltip } from "../../../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../../../components/ui/Clickable";
import { Toast } from "../../../../../../components/ui/feedback/Toast";
import { useOptionalAccessToken } from "../../../../../../context/authState";
import { useBusyAction } from "../../../../../../hooks/common/useBusyAction";
import { useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { TaskProps } from "../../../../../../types/tasks";
import { isWebUrl, safeWebHref } from "../../../../../../utils/safeHref";
import { getPageTitle } from "../../../../utils/getPageTitle";
import { brandColor, resolveLinkBrand } from "../../../../utils/linkBrandIcons";

type LinkItem = {
    id: string;
    url: string;
    title: string;
    isGitHub: boolean;
    // Carried through from `task.links` so saves preserve the flag.
    // Without this, the initial mapping below would strip it and every
    // save would wipe `isAutoLinked` from every link, breaking the
    // PR-column persistence path (Source 2 in `pulls-for-task`).
    isAutoLinked?: boolean;
};

type DynamicURLManagerProps = {
    taskContent?: TaskProps;
    setTaskContent?: (value: TaskProps) => void;
    setTaskUpdated?: (value: boolean) => void;
    // Lowercased PR urls the Delivery row already shows. Auto-linked
    // entries for them are hidden from the list but kept in `links`:
    // they're read-only here anyway, and the PR column still reads the
    // flag (Source 2 in `pulls-for-task`).
    hiddenAutoLinkUrls?: Set<string>;
    /** The links are shown and open; none can be added, edited or removed. */
    readOnly?: boolean;
};

export const DynamicURLManager = (props: DynamicURLManagerProps) => {
    const { taskContent, setTaskContent, setTaskUpdated, hiddenAutoLinkUrls, readOnly } = props;
    const { t } = useTranslation(withTasks);
    // Optional: a missing token only means no fetched title.
    const accessToken = useOptionalAccessToken();
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const [links, setLinks] = useState<LinkItem[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isAddingNew, setIsAddingNew] = useState(false);
    const [newUrl, setNewUrl] = useState("");
    const [newTitle, setNewTitle] = useState("");
    const [error, setError] = useState("");
    const [errorOpen, setErrorOpen] = useState(false);
    // A link with no title waits for the page's title: one run, with a spinner.
    const adding = useBusyAction();

    // Check if URL is a GitHub link
    const isGitHubURL = (url: string): boolean => {
        return /^https:\/\/github\.com\/.+/.test(url);
    };

    // Validate URL
    // A web link only. `new URL` alone parses `javascript:alert(1)` happily, and
    // the link is later rendered as an `href` for the whole team (MIP-821).
    const isValidUrl = (inputUrl: string): boolean => isWebUrl(inputUrl);

    // Initialize links from taskContent. We use `link.id` as-is rather
    // than re-prefixing it — earlier this re-mapped to `link-${link.id}`
    // which (a) wrote prefixed ids back into `taskContent.links` and
    // (b) re-prefixed them on every render, so the local-state id and
    // the persisted id drifted apart over time. With ids stable, the
    // delete handler's filter matches reliably and the save round-trip
    // preserves the same id end-to-end.
    useEffect(() => {
        const initialLinks: LinkItem[] = [];
        if (taskContent?.links) {
            initialLinks.push(
                ...taskContent.links.map((link) => ({
                    id: link.id,
                    url: link.url,
                    title: link.title,
                    isGitHub: isGitHubURL(link.url),
                    isAutoLinked: link.isAutoLinked,
                }))
            );
        }
        setLinks(initialLinks);
    }, [taskContent?.links]);

    // Handle adding a new link
    const handleAddLink = async () => {
        if (!isValidUrl(newUrl)) {
            setErrorOpen(true);
            setError(t.tasks.dynamicUrl.invalidUrl);
            return;
        }

        let pageTitle: string = newTitle;
        if (pageTitle === "") {
            pageTitle = (await getPageTitle(accessToken, newUrl)) ?? newUrl;
        }

        const isGitHub = isGitHubURL(newUrl);
        const newLink: LinkItem = {
            id: `link-${Date.now()}`,
            url: newUrl,
            title: pageTitle,
            isGitHub,
        };

        const updatedLinks = [...links, newLink];
        setLinks(updatedLinks);
        updateTaskContent(updatedLinks);

        // Reset form
        setNewUrl("");
        setNewTitle("");
        setIsAddingNew(false);
        setError("");
    };

    // Handle editing a link
    const handleEditLink = async (id: string, url: string, title: string) => {
        if (!isValidUrl(url)) {
            setErrorOpen(true);
            setError(t.tasks.dynamicUrl.invalidUrl);
            return;
        }

        let pageTitle: string = title;
        if (pageTitle === "") {
            pageTitle = (await getPageTitle(accessToken, url)) ?? url;
        }

        const isGitHub = isGitHubURL(url);
        const updatedLinks = links.map((link) =>
            link.id === id ? { ...link, url, title: pageTitle, isGitHub } : link
        );

        setLinks(updatedLinks);
        updateTaskContent(updatedLinks);
        setEditingId(null);
        setError("");
    };

    // Handle deleting a link
    const handleDeleteLink = (id: string) => {
        const updatedLinks = links.filter((link) => link.id !== id);
        setLinks(updatedLinks);
        updateTaskContent(updatedLinks);
    };

    // Update task content with new links
    const updateTaskContent = (updatedLinks: LinkItem[]) => {
        if (taskContent && setTaskContent) {
            setTaskContent({
                ...taskContent,
                links: updatedLinks,
            });

            if (setTaskUpdated) {
                setTaskUpdated(true);
            }
        }
    };

    return (
        <Box sx={{ width: "100%" }}>
            {/* Display existing links. Filtered at render only — the
                edit/delete handlers work on the full `links`, so a hidden
                entry survives every save. */}
            {links
                .filter((link) => !isHiddenAutoLink(link, hiddenAutoLinkUrls))
                .map((link) => (
                    <LinkDisplay
                        key={link.id}
                        editingId={editingId}
                        link={link}
                        readOnly={readOnly}
                        onDelete={handleDeleteLink}
                        onEdit={setEditingId}
                        onSave={handleEditLink}
                    />
                ))}

            {/* Add new link form */}
            {readOnly ? null : isAddingNew ? (
                // flexWrap so the fixed-ish inputs stack onto extra rows
                // in a narrow pane instead of blowing past the frame.
                <Stack
                    alignItems="center"
                    direction="row"
                    justifyContent="flex-start"
                    spacing={1}
                    sx={{ mt: 1, flexWrap: "wrap", rowGap: 1 }}
                >
                    <LinkIcon sx={{ color: "text.secondary" }} />
                    <Input
                        placeholder={t.tasks.dynamicUrl.urlPlaceholder}
                        size="sm"
                        sx={{ width: "250px", maxWidth: "100%", height: "30px" }}
                        type="url"
                        value={newUrl}
                        onChange={(e) => setNewUrl(e.target.value)}
                    />
                    <Input
                        placeholder={t.tasks.dynamicUrl.titlePlaceholder}
                        size="sm"
                        sx={{ width: "200px", maxWidth: "100%", height: "30px" }}
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                    />
                    <Button
                        color="primary"
                        loading={adding.busy}
                        size="sm"
                        variant="outlined"
                        onClick={() => void adding.run(handleAddLink)}
                    >
                        {t.tasks.dynamicUrl.addButton}
                    </Button>
                    <Button
                        color="neutral"
                        size="sm"
                        variant="plain"
                        onClick={() => {
                            setIsAddingNew(false);
                            setNewUrl("");
                            setNewTitle("");
                            setError("");
                        }}
                    >
                        {t.tasks.dynamicUrl.cancelButton}
                    </Button>
                </Stack>
            ) : (
                // Inline CTA pill, matching the "Add dependencies"
                // empty-state in `TaskDependenciesBlock` so the two
                // metadata-panel call-to-actions read as a single
                // visual system rather than competing button styles.
                <AppTooltip title={t.tasks.dynamicUrl.addLinkTooltip}>
                    <Clickable
                        sx={{
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 0.6,
                            px: 0.85,
                            py: 0.35,
                            borderRadius: "8px",
                            color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.6)",
                            transition: "background 0.15s ease, color 0.15s ease",
                            "&:hover": {
                                background: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)",
                                color: isDark ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.9)",
                            },
                        }}
                        onActivate={() => setIsAddingNew(true)}
                    >
                        <AddRoundedIcon sx={{ fontSize: 18 }} />
                        <Typography level="body-sm" sx={{ fontWeight: 500 }}>
                            {t.tasks.dynamicUrl.addLinkButton}
                        </Typography>
                    </Clickable>
                </AppTooltip>
            )}

            {/* Error Snackbar */}
            {error && (
                <Toast open={errorOpen} tone="danger" onClose={() => setErrorOpen(false)}>
                    {error}
                </Toast>
            )}
        </Box>
    );
};

// Only auto-linked entries are ever hidden: a link the user added by
// hand is theirs to edit or delete, even when a delivery row repeats it.
const isHiddenAutoLink = (link: LinkItem, hidden: Set<string> | undefined): boolean =>
    !!link.isAutoLinked && !!hidden?.has(link.url.toLowerCase().replace(/\/$/, ""));

// Leading icon for a link row: a recognizable brand glyph (Slack, Notion,
// Figma, GitHub, …) when we know the host, otherwise the generic chain
// icon. Brand glyphs get the same muted `text.secondary` tint as every
// other metadata icon so the list stays one visual system in light/dark.
const LinkLeadIcon = ({ url }: { url: string }) => {
    const { mode } = useColorScheme();
    const brand = resolveLinkBrand(url);
    if (!brand) {
        return <LinkIcon sx={{ color: "text.secondary", fontSize: "20px" }} />;
    }
    return (
        <SvgIcon
            sx={{ color: brandColor(brand, mode === "dark"), fontSize: "20px" }}
            viewBox="0 0 24 24"
        >
            <title>{brand.title}</title>
            <path d={brand.path} />
        </SvgIcon>
    );
};

// Link display component
type LinkDisplayProps = {
    link: LinkItem;
    readOnly?: boolean;
    editingId: string | null;
    onEdit: (id: string | null) => void;
    onSave: (id: string, url: string, title: string) => unknown;
    onDelete: (id: string) => void;
};

const LinkDisplay = (props: LinkDisplayProps) => {
    const { link, editingId, onEdit, onSave, onDelete, readOnly } = props;
    const { t } = useTranslation(withTasks);
    const [editUrl, setEditUrl] = useState(link.url);
    const [editTitle, setEditTitle] = useState(link.title);
    // The only value that may reach an `href` below: the stored URL if it is a web
    // link, `undefined` if it is not (a `javascript:` URL stored before the form
    // refused them). Computed once so the anchor and its guard cannot disagree.
    const webHref = safeWebHref(link.url);
    const saving = useBusyAction();

    useEffect(() => {
        if (editingId !== link.id) {
            setEditUrl(link.url);
            setEditTitle(link.title);
        }
    }, [editingId, link]);

    if (editingId === link.id) {
        return (
            // flexWrap: same narrow-pane treatment as the add-new form.
            <Stack
                alignItems="center"
                direction="row"
                justifyContent="flex-start"
                spacing={1}
                sx={{ mt: 1, flexWrap: "wrap", rowGap: 1 }}
            >
                <LinkLeadIcon url={link.url} />
                <Input
                    placeholder={t.tasks.dynamicUrl.urlPlaceholder}
                    size="sm"
                    sx={{ width: "250px", maxWidth: "100%", height: "30px" }}
                    type="url"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                />
                <Input
                    placeholder={t.tasks.dynamicUrl.titlePlaceholderShort}
                    size="sm"
                    sx={{ width: "200px", maxWidth: "100%", height: "30px" }}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                />
                <Button
                    color="primary"
                    loading={saving.busy}
                    size="sm"
                    variant="outlined"
                    onClick={() =>
                        void saving.run(async () => onSave(link.id, editUrl, editTitle))
                    }
                >
                    {t.tasks.dynamicUrl.saveButton}
                </Button>
                <Button color="neutral" size="sm" variant="plain" onClick={() => onEdit(null)}>
                    {t.tasks.dynamicUrl.cancelButton}
                </Button>
            </Stack>
        );
    }

    return (
        <Stack
            alignItems="center"
            direction="row"
            justifyContent="flex-start"
            sx={{ minWidth: 0 }}
        >
            <LinkLeadIcon url={link.url} />
            {/* minWidth: 0 lets the title actually shrink+ellipsize in a
                narrow pane — without it a long URL/title pinned the row
                at its content width and shoved the edit/delete buttons
                past the pane edge. The 500px cap keeps icons adjacent
                to the text on wide panes (no flex-grow on purpose). */}
            <Typography
                sx={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    maxWidth: "500px",
                    minWidth: 0,
                    marginLeft: "10px",
                }}
            >
                {/* A link stored before the form refused non-web schemes may still
                    be a `javascript:` URL, so the href is checked at render time
                    too, and a refused one is shown as plain text, not a link. */}
                {webHref ? (
                    <a href={webHref} rel="noopener noreferrer" target="_blank">
                        {link.title}
                    </a>
                ) : (
                    <span title={link.url}>{link.title}</span>
                )}
            </Typography>
            {/* Edit / Delete buttons are hidden for auto-linked entries:
                Source 2 in `pulls-for-task` uses the `isAutoLinked` flag
                for PR-column persistence, and those entries are owned by
                the auto-discovery effect in TaskMainBlock. Editing or
                deleting one by hand would either get reintroduced on the
                next discovery pass or break the column. */}
            {!readOnly && !link.isAutoLinked && (
                <>
                    <AppTooltip title={t.tasks.dynamicUrl.editTooltip}>
                        <IconButton
                            color="neutral"
                            size="sm"
                            sx={{ flexShrink: 0 }}
                            onClick={() => onEdit(link.id)}
                        >
                            <EditIcon />
                        </IconButton>
                    </AppTooltip>
                    <AppTooltip title={t.tasks.dynamicUrl.deleteTooltip}>
                        <IconButton
                            color="danger"
                            size="sm"
                            sx={{ flexShrink: 0 }}
                            onClick={() => onDelete(link.id)}
                        >
                            <DeleteIcon />
                        </IconButton>
                    </AppTooltip>
                </>
            )}
        </Stack>
    );
};
