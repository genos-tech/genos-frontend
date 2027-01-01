import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import { Panel } from "react-resizable-panels";

import { usePaneMaxSize } from "../../../../components/layout/listPane/listPaneContext";
import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { useTranslation } from "../../../../i18n";

/** The empty state alone, for a place that is already inside a `Panel`. */
export const SelectChatEmptyState = () => {
    const { t } = useTranslation();

    return (
        <EmptyState
            body={t.chat.emptyPane.subtitle}
            data-empty="chat-pane"
            icon={<ChatBubbleOutlineRoundedIcon />}
            title={t.chat.emptyPane.title}
            fill
        />
    );
};

interface SelectChatPanelProps {
    setMainChatPanelSize: (size: number) => void;
}

export const SelectChatPanel = ({ setMainChatPanelSize }: SelectChatPanelProps) => {
    const maxSize = usePaneMaxSize(80);
    return (
        <Panel
            defaultSize={70}
            id={"9"}
            maxSize={maxSize}
            minSize={30}
            order={9}
            onResize={setMainChatPanelSize}
        >
            <SelectChatEmptyState />
        </Panel>
    );
};
