import { useRef, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * A row of tabs (WAI-ARIA tabs pattern, automatic activation). The active one's
 * content goes in a `TabPanel` with the same `idPrefix`.
 */
export function Tabs<Key extends string>({
    idPrefix,
    label,
    tabs,
    active,
    onChange,
}: {
    idPrefix: string;
    label: string;
    tabs: ReadonlyArray<{ key: Key; label: string; Icon: LucideIcon }>;
    active: Key;
    onChange: (key: Key) => void;
}) {
    const refs = useRef<Array<HTMLButtonElement | null>>([]);

    // Arrow keys move between tabs.
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!delta) return;
        event.preventDefault();
        const from = tabs.findIndex((tab) => tab.key === active);
        const next = (from + delta + tabs.length) % tabs.length;
        onChange(tabs[next].key);
        refs.current[next]?.focus();
    };

    return (
        <div aria-label={label} className="lp-tabs" role="tablist" onKeyDown={onKeyDown}>
            {tabs.map(({ key, label: text, Icon }, index) => (
                <button
                    key={key}
                    ref={(el) => {
                        refs.current[index] = el;
                    }}
                    aria-controls={`${idPrefix}-panel-${key}`}
                    aria-selected={key === active}
                    id={`${idPrefix}-${key}`}
                    role="tab"
                    tabIndex={key === active ? 0 : -1}
                    type="button"
                    onClick={() => onChange(key)}
                >
                    <Icon aria-hidden />
                    {text}
                </button>
            ))}
        </div>
    );
}

export function TabPanel({
    idPrefix,
    tab,
    className,
    children,
}: {
    idPrefix: string;
    /** The active tab's key. */
    tab: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            aria-labelledby={`${idPrefix}-${tab}`}
            className={className}
            id={`${idPrefix}-panel-${tab}`}
            role="tabpanel"
        >
            {children}
        </div>
    );
}
