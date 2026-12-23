import { Dispatch, SetStateAction, useRef } from "react";

/**
 * Sending from an add field: it empties at once, ready for the next to-do, and
 * a title the server did not save comes back, in front of anything typed since.
 */
export const useSendTitle = (setValue: Dispatch<SetStateAction<string>>) => {
    // What has come back since the last send, so that two come back in order.
    const returnedRef = useRef("");
    return async (title: string, save: () => Promise<boolean | void>) => {
        returnedRef.current = "";
        setValue("");
        if ((await save()) !== false) return;
        const before = returnedRef.current;
        returnedRef.current = before ? `${before} ${title}` : title;
        setValue((current) => {
            if (current === "") return title;
            if (before === "" || !current.startsWith(before)) return `${title} ${current}`;
            const since = current.slice(before.length).trimStart();
            return [before, title, since].filter(Boolean).join(" ");
        });
    };
};
