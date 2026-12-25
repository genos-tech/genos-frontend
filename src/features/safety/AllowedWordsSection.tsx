import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Chip,
    ChipDelete,
    FormControl,
    FormHelperText,
    Input,
    Typography,
} from "@mui/joy";

import { EmptyState } from "../../components/ui/feedback/EmptyState";
import { TOUCH_TARGET } from "../../components/ui/touchTargets";
import { useAuth } from "../../context/authState";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../i18n";
import { compareText } from "../../i18n/collate";
import { withSafety } from "../../i18n/sections/safety";
import { g, type } from "../../theme/tokens";
import {
    addAllowedWord,
    ALLOWED_WORD_MAX,
    listAllowedWords,
    removeAllowedWord,
    type AllowedWord,
} from "./safetyApi";
import { useSafetyOn } from "./safetySwitch";

/** How long the word just allowed stays marked. */
const MARK_MS = 2500;

type List =
    | { status: "loading" }
    | { status: "error" }
    | { status: "hidden" }
    | { status: "ready"; words: AllowedWord[] };

const byWord = (a: AllowedWord, b: AllowedWord) => compareText(a.word, b.word);

/**
 * Settings > Security: the words this team may use although the word filter knows them.
 *
 * For the team's owner and editors only: the caller passes a team id only for them, and a server
 * that says otherwise hides the section.
 */
export const AllowedWordsSection = ({ teamId }: { teamId: string }) => {
    const on = useSafetyOn();
    // Keyed, so nothing of one team's list is ever shown under another.
    return on && teamId ? <TeamWords key={teamId} teamId={teamId} /> : null;
};

const TeamWords = ({ teamId }: { teamId: string }) => {
    const { t } = useTranslation(withSafety);
    const w = t.safety.words;
    const { accessToken } = useAuth();
    const { getToken } = useTokenSession(accessToken);
    const [list, setList] = useState<List>({ status: "loading" });
    const [text, setText] = useState("");
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<ReadonlySet<number>>(new Set());
    const [failure, setFailure] = useState<string | null>(null);
    const [marked, setMarked] = useState<number | null>(null);
    const titleId = useId();
    const titleRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const markedRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        setList({ status: "loading" });
        const res = await listAllowedWords(getToken(), teamId);
        if (res.ok) setList({ status: "ready", words: [...res.data.words].sort(byWord) });
        else setList({ status: res.status === 403 ? "hidden" : "error" });
    }, [getToken, teamId]);

    useEffect(() => {
        void load();
    }, [load]);

    // A long list: bring the word just allowed into view, then let its mark go.
    useEffect(() => {
        if (marked === null) return;
        markedRef.current?.scrollIntoView?.({ block: "nearest" });
        const timer = window.setTimeout(() => setMarked(null), MARK_MS);
        return () => window.clearTimeout(timer);
    }, [marked]);

    if (list.status === "loading" || list.status === "hidden") return null;

    const change = (next: (words: AllowedWord[]) => AllowedWord[]) =>
        setList((prev) =>
            prev.status === "ready" ? { status: "ready", words: next(prev.words) } : prev
        );

    const add = async () => {
        const word = text.trim();
        if (!word || adding) return;
        setAdding(true);
        setFailure(null);
        const res = await addAllowedWord(getToken(), teamId, word);
        setAdding(false);
        if (!res.ok) {
            setFailure(res.code === "word_limit" ? w.full : w.addFailed);
            return;
        }
        const row = res.data.word;
        change((words) => [...words.filter((x) => x.id !== row.id), row].sort(byWord));
        setText("");
        setMarked(row.id);
        inputRef.current?.focus();
    };

    const remove = async (row: AllowedWord) => {
        setRemoving((prev) => new Set(prev).add(row.id));
        setFailure(null);
        const res = await removeAllowedWord(getToken(), teamId, row.id);
        setRemoving((prev) => {
            const next = new Set(prev);
            next.delete(row.id);
            return next;
        });
        // Already gone (another manager removed it) is what was asked for.
        if (!res.ok && res.status !== 404) {
            setFailure(fmt(w.removeFailed, { word: row.word }));
            return;
        }
        change((words) => words.filter((x) => x.id !== row.id));
        // The pressed button goes with its word; keep the keyboard in the section.
        titleRef.current?.focus();
    };

    return (
        <Box aria-labelledby={titleId} component="section" data-testid="allowed-words">
            <Typography
                ref={titleRef}
                id={titleId}
                level="title-sm"
                sx={{ outline: "none" }}
                tabIndex={-1}
            >
                {w.title}
            </Typography>
            <Typography sx={{ ...type("body-xs"), color: g.text.secondary, mb: 1 }}>
                {w.hint}
            </Typography>
            {list.status === "error" ? (
                <Alert
                    color="danger"
                    size="sm"
                    endDecorator={
                        <Button
                            color="danger"
                            size="sm"
                            variant="soft"
                            onClick={() => void load()}
                        >
                            {t.safety.report.tryAgain}
                        </Button>
                    }
                >
                    {w.loadFailed}
                </Alert>
            ) : (
                <>
                    <Box
                        component="form"
                        sx={{ display: "flex", gap: 1, maxWidth: 420 }}
                        onSubmit={(event: React.FormEvent) => {
                            event.preventDefault();
                            void add();
                        }}
                    >
                        <FormControl error={failure !== null} sx={{ flex: 1, minWidth: 0 }}>
                            <Input
                                placeholder={w.input}
                                size="sm"
                                sx={{ minHeight: { xs: TOUCH_TARGET, md: 32 } }}
                                value={text}
                                slotProps={{
                                    input: {
                                        "aria-label": w.input,
                                        maxLength: ALLOWED_WORD_MAX,
                                        ref: inputRef,
                                        // An empty field must not be `auto`: the placeholder
                                        // would read left to right in Arabic.
                                        dir: text ? "auto" : undefined,
                                    },
                                }}
                                onChange={(event) => {
                                    setText(event.target.value);
                                    setFailure(null);
                                }}
                            />
                            {failure && <FormHelperText role="alert">{failure}</FormHelperText>}
                        </FormControl>
                        <Button
                            disabled={!text.trim()}
                            loading={adding}
                            size="sm"
                            type="submit"
                            sx={{
                                alignSelf: "flex-start",
                                flexShrink: 0,
                                minHeight: { xs: TOUCH_TARGET, md: 32 },
                            }}
                        >
                            {w.add}
                        </Button>
                    </Box>
                    {list.words.length === 0 ? (
                        <EmptyState body={w.none} data-empty="allowed-words" size="xs" />
                    ) : (
                        <Box
                            component="ul"
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 1,
                                listStyle: "none",
                                m: 0,
                                mt: 1.5,
                                p: 0,
                            }}
                        >
                            {list.words.map((row) => (
                                <Box key={row.id} component="li" sx={{ maxWidth: "100%" }}>
                                    <Chip
                                        ref={row.id === marked ? markedRef : undefined}
                                        color={row.id === marked ? "primary" : "neutral"}
                                        data-marked={row.id === marked || undefined}
                                        size="md"
                                        variant={row.id === marked ? "solid" : "soft"}
                                        endDecorator={
                                            <ChipDelete
                                                aria-label={fmt(w.remove, { word: row.word })}
                                                color={row.id === marked ? "primary" : "neutral"}
                                                disabled={removing.has(row.id)}
                                                variant={row.id === marked ? "solid" : "soft"}
                                                onDelete={() => void remove(row)}
                                            />
                                        }
                                        slotProps={{
                                            label: {
                                                sx: {
                                                    whiteSpace: "normal",
                                                    overflowWrap: "anywhere",
                                                },
                                            },
                                        }}
                                        sx={{
                                            maxWidth: "100%",
                                            "@media (pointer: coarse)": {
                                                "--Chip-minHeight": `${TOUCH_TARGET}px`,
                                                "--Chip-deleteSize": "36px",
                                            },
                                        }}
                                    >
                                        <bdi>{row.word}</bdi>
                                    </Chip>
                                </Box>
                            ))}
                        </Box>
                    )}
                </>
            )}
        </Box>
    );
};
