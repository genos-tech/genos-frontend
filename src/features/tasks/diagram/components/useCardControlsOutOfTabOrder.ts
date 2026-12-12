import { useLayoutEffect, useRef } from "react";

/**
 * MIP-1830: on the graph, a card is one Tab stop (React Flow's node wrapper, named by the
 * card). The controls inside it are taken out of the Tab order: a keyboard user opens the
 * preview, which has all of them. Mouse and touch are unchanged. Set after every render, so a
 * control that appears later is covered too. Give the returned ref to the card's root.
 */
export const useCardControlsOutOfTabOrder = (onCanvas: boolean) => {
    const cardRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (!onCanvas) return;
        cardRef.current
            ?.querySelectorAll<HTMLElement>("button, input, select, textarea, [tabindex]")
            .forEach((el) => el.setAttribute("tabindex", "-1"));
    });
    return cardRef;
};
