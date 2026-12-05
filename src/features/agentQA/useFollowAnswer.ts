import { useEffect, useRef, useState } from "react";

// How close to the end still counts as "at the bottom" when scrolling back down. Wider than a
// line or two: more of the answer can arrive between the reader getting there and the event.
const RESUME_PX = 64;

const scrollParent = (el: HTMLElement): HTMLElement | null => {
    for (let node = el.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(window.getComputedStyle(node).overflowY)) return node;
    }
    return null;
};

/**
 * Keeps the end of a streaming answer in view (MIP-2761). Put the returned ref on the element
 * that grows; the nearest scrolling ancestor is the one that moves.
 *
 * Following starts with each answer, stops as soon as the reader scrolls up, and resumes when
 * they come back to the bottom. It jumps rather than glides, so there is no motion to reduce and
 * nothing for a token-by-token stream to chase. Nothing moves once the answer has finished.
 */
export const useFollowAnswer = (isStreaming: boolean) => {
    const [content, setContent] = useState<HTMLElement | null>(null);
    const followingRef = useRef(true);
    const streamingRef = useRef(isStreaming);
    const wasStreamingRef = useRef(false);

    useEffect(() => {
        streamingRef.current = isStreaming;
        const started = isStreaming && !wasStreamingRef.current;
        const finished = !isStreaming && wasStreamingRef.current;
        wasStreamingRef.current = isStreaming;
        if (started) followingRef.current = true;
        const scroller = content && scrollParent(content);
        // `finished`: what arrives with the end (sources, an approval card) is shown too.
        if (scroller && (started || finished) && followingRef.current) {
            scroller.scrollTop = scroller.scrollHeight;
        }
    }, [isStreaming, content]);

    useEffect(() => {
        const scroller = content && scrollParent(content);
        if (!content || !scroller) return;
        let lastTop = scroller.scrollTop;
        const onScroll = () => {
            const top = scroller.scrollTop;
            const left = scroller.scrollHeight - scroller.clientHeight - top;
            // Upward means the reader (our own scrolls only go down). A shrinking answer also
            // moves the position up, but leaves it at the very end.
            if (top < lastTop && left > 1) followingRef.current = false;
            else if (top > lastTop && left <= RESUME_PX) followingRef.current = true;
            lastTop = top;
        };
        scroller.addEventListener("scroll", onScroll, { passive: true });
        const observer =
            typeof ResizeObserver === "undefined"
                ? null
                : new ResizeObserver(() => {
                      if (streamingRef.current && followingRef.current) {
                          scroller.scrollTop = scroller.scrollHeight;
                      }
                  });
        observer?.observe(content);
        return () => {
            scroller.removeEventListener("scroll", onScroll);
            observer?.disconnect();
        };
    }, [content]);

    return setContent;
};
