/** Tells the rest of the page how tall a part of the call is, so that nothing lies over it. */
import { useLayoutEffect, type RefObject } from "react";

/** The top of the call window: the cards of other calls stand below it. */
export const CALL_HEADER_HEIGHT_VAR = "--huddle-call-header-h";

/** Keeps the element's height in a variable of the document, for as long as it is there. */
export const usePublishedHeight = (ref: RefObject<HTMLElement | null>, name: string): void => {
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const root = document.documentElement;
        const publish = () => root.style.setProperty(name, `${element.offsetHeight}px`);
        publish();
        const observer = new ResizeObserver(publish);
        observer.observe(element);
        return () => {
            observer.disconnect();
            root.style.removeProperty(name);
        };
    }, [ref, name]);
};
