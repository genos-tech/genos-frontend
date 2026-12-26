/** A raised hand and a reaction on a face, and the hands for a screen reader (MIP-3964). */
import { keyframes } from "@emotion/react";
import { Box } from "@mui/joy";
import { createPortal } from "react-dom";

import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g } from "../../theme/tokens";
import { MINE, useHandUp, useSignals } from "./callSignals";
import type { CallPerson } from "./types";

const rise = keyframes`
    from { opacity: 0; transform: translateY(8px) scale(0.6); }
`;

const useReaction = (person: CallPerson) =>
    useSignals((s) => s.reactions.get(person.isMe ? MINE : person.id));

/** In a corner of a tile, or small on a face in the line at the top. */
export const SignalMarks = ({ person, small }: { person: CallPerson; small?: boolean }) => {
    const handUp = useHandUp(person);
    const reaction = useReaction(person);
    if (!handUp && !reaction) return null;
    return (
        <Box
            data-testid="huddle-marks"
            sx={{
                position: "absolute",
                top: small ? -6 : 8,
                insetInlineEnd: small ? -4 : 8,
                display: "flex",
                gap: small ? 0 : 0.5,
                zIndex: 2,
                pointerEvents: "none",
                lineHeight: 1,
                fontSize: small ? 12 : 24,
                "& > span": {
                    ...(!small && {
                        p: 0.5,
                        borderRadius: g.radius.full,
                        background: g.surface.raised,
                    }),
                    animation: `${rise} 200ms ease-out`,
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                },
            }}
            aria-hidden
        >
            {handUp && <span>✋</span>}
            {reaction && <span key={reaction}>{reaction}</span>}
        </Box>
    );
};

const Raised = ({ person }: { person: CallPerson }) => {
    const { live, people } = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(person.userId, people.someone);
    return <div>{fmt(live.raised, { name })}</div>;
};

/** Read out as hands go up, also while the full view is closed. */
export const HandAnnouncer = ({ people }: { people: readonly CallPerson[] }) => {
    const hands = useSignals((s) => s.hands);
    return createPortal(
        <Box
            aria-live="polite"
            data-testid="huddle-hands"
            sx={{
                position: "fixed",
                width: 1,
                height: 1,
                overflow: "hidden",
                clipPath: "inset(50%)",
                whiteSpace: "nowrap",
            }}
        >
            {people
                .filter((person) => !person.isMe && hands.has(person.id))
                .map((person) => (
                    <Raised key={person.id} person={person} />
                ))}
        </Box>,
        document.body
    );
};
