import { Box, Typography } from "@mui/joy";

import { g } from "../../../../theme/tokens";
import { TaskAiAskStrip } from "../../../tasks/components/contents/base/sub/TaskAiAskStrip";
import { holdsAiMention } from "../../../tasks/services/commentAiAsks";
import { useChatAiAsk } from "../../hooks/useChatAiAsks";

type Props = {
    channelId: string;
    messageId: string;
    /** Changes when the message is edited. */
    version: string;
};

const Line = ({ channelId, messageId, version }: Props) => {
    const { ask, failed, act } = useChatAiAsk(channelId, messageId, version);
    if (!ask) return null;
    return (
        <Box data-testid="chat-ai-ask" sx={{ minWidth: 0 }}>
            <TaskAiAskStrip ask={ask} failed={failed} onAct={act} />
            {ask.result && (
                <Typography
                    level="body-sm"
                    sx={{ color: g.text.secondary, overflowWrap: "anywhere", pl: 3 }}
                >
                    {ask.result}
                </Typography>
            )}
        </Box>
    );
};

/**
 * Under the person's own message that asks their AI app (MIP-4344): where it stands, what came of
 * it, and their buttons. A message without the mention costs nothing.
 */
export const ChatAiAskLine = ({
    content,
    ...props
}: Props & {
    content: unknown;
}) => (holdsAiMention(content) ? <Line {...props} /> : null);
