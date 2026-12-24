import { toast } from "../../components/ui/feedback/toastStore";
import { useAuth } from "../../context/authState";
import { fmt, useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { forgetBlock, rememberBlock } from "./blockStore";
import { blockPerson, unblockPerson } from "./safetyApi";

type Person = { userId: string; userName: string };

/** Block and unblock, each with the words that say what happened. */
export const useBlockActions = () => {
    const { t } = useTranslation(withSafety);
    const { accessToken } = useAuth();
    const { report: r, block: b } = t.safety;

    const unblock = async ({ userId, userName: name }: Person): Promise<boolean> => {
        const res = await unblockPerson(accessToken, userId);
        if (!res.ok) {
            toast.error(fmt(r.unblockFailed, { name }));
            return false;
        }
        forgetBlock(userId);
        toast.neutral(fmt(r.unblocked, { name }));
        return true;
    };

    /** `before`: what else just happened ("Report sent …"), said in the same message. */
    const block = async (person: Person, before = ""): Promise<{ error: string | null }> => {
        const res = await blockPerson(accessToken, person.userId);
        if (!res.ok) {
            return { error: res.code === "block_limit" ? b.limit : b.failed };
        }
        rememberBlock(res.data.block);
        toast.success(`${before} ${fmt(r.blockedToo, { name: person.userName })}`.trim(), {
            action: { label: r.undoBlock, onClick: () => void unblock(person) },
        });
        return { error: null };
    };

    return { block, unblock };
};
