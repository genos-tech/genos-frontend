import { keyframes } from "@emotion/react";
import { Box } from "@mui/joy";

import type { AvatarSize } from "../../components/ui/avatars/BaseAvatar";
import { UserAvatar } from "../../components/ui/avatars/UserAvatar";
import { g } from "../../theme/tokens";

const pulse = keyframes`
    50% { box-shadow: 0 0 0 2px var(--huddle-gap), 0 0 0 5px var(--huddle-ring); }
`;

/** A person's picture; a ring while they speak. */
export const HuddleFace = ({
    userId,
    speaking,
    size,
}: {
    userId: string | null;
    speaking: boolean;
    size: AvatarSize;
}) => (
    <Box
        sx={{
            "--huddle-gap": g.surface.default,
            "--huddle-ring": g.accent.solid,
            display: "flex",
            flexShrink: 0,
            borderRadius: g.radius.full,
            background: g.surface.default,
            ...(speaking && {
                boxShadow: "0 0 0 2px var(--huddle-gap), 0 0 0 4px var(--huddle-ring)",
                position: "relative",
                zIndex: 1,
                animation: `${pulse} 1.4s ease-in-out infinite`,
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }),
        }}
    >
        <UserAvatar clickable={false} showPulseDot={false} size={size} userId={userId} />
    </Box>
);
