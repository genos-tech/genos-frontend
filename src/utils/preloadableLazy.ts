import {
    Component,
    createElement,
    lazy,
    Suspense,
    useEffect,
    useState,
    type ComponentProps,
    type ComponentType,
    type ReactNode,
} from "react";

export type Preloadable<P> = {
    /** The component: drawn at once when its code is here, else behind `Fallback`. */
    Component: ComponentType<P>;
    /** Fetches the code ahead of the first draw. Never rejects: a failure is met at the draw. */
    preload: () => Promise<void>;
};

/** A chunk can be gone (the app was redeployed under an open tab): that must stay local. */
class LoadBoundary extends Component<
    { arrived: () => boolean; failed: ReactNode; children?: ReactNode },
    { error: unknown }
> {
    state: { error: unknown } = { error: null };

    static getDerivedStateFromError(error: unknown) {
        return { error };
    }

    render() {
        if (this.state.error === null) return this.props.children;
        // The code is here, so this is a fault in the dialog: not this boundary's to hide.
        if (this.props.arrived()) throw this.state.error;
        return this.props.failed;
    }
}

/**
 * A dialog that is fetched apart from the entry chunk and that opens as it did before once
 * `preload` has run.
 *
 * `lazy()` alone is not enough for that: it suspends on its first draw even when the module
 * has arrived, and React then holds the content back for a moment after the fallback.
 */
export const preloadableLazy = <P extends object>(
    load: () => Promise<ComponentType<P>>,
    Fallback: ComponentType<P>,
    Failed: ComponentType<P>
): Preloadable<P> => {
    let loaded: ComponentType<P> | undefined;
    const fetch = () =>
        load().then((component) => {
            loaded = component;
            return { default: component };
        });
    const Lazy = lazy(fetch) as unknown as ComponentType<P>;

    const Component = (props: P) => {
        // Fixed for the life of this mount: changing the type later would remount the dialog
        // and drop what the person had typed in it.
        const [Impl] = useState<ComponentType<P>>(() => loaded ?? Lazy);
        return createElement(
            LoadBoundary,
            { arrived: () => loaded !== undefined, failed: createElement(Failed, props) },
            createElement(
                Suspense,
                { fallback: createElement(Fallback, props) },
                createElement(Impl, props)
            )
        );
    };

    return {
        Component,
        preload: () =>
            fetch().then(
                () => undefined,
                () => undefined
            ),
    };
};

/**
 * `lazy()` for a screen: when its code cannot be fetched, `Failed` is drawn where the screen
 * would have been and the rest of the app stays up. The caller keeps its own `Suspense`.
 */
// `any` is what `React.lazy` itself asks for: the props are read back from the component.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const lazyScreen = <T extends ComponentType<any>>(
    load: () => Promise<{ default: T }>,
    Failed: ComponentType<NoInfer<ComponentProps<T>>>
): ComponentType<ComponentProps<T>> => {
    let loaded = false;
    const Lazy = lazy(() =>
        load().then((module) => {
            loaded = true;
            return module;
        })
    ) as unknown as ComponentType<ComponentProps<T>>;

    return (props: ComponentProps<T>) =>
        createElement(
            LoadBoundary,
            { arrived: () => loaded, failed: createElement(Failed, props) },
            createElement(Lazy, props)
        );
};

/**
 * `lazyScreen` for a screen that shows `pending` (nothing) until its code is here, with no `Suspense`:
 * after a fallback React holds the content back for about 300 ms even when the code has
 * already arrived, which is what a first opening then waits for (MIP-3181).
 */
export const screenWhenLoaded = <P extends object>(
    load: () => Promise<ComponentType<P>>,
    Failed: ComponentType<P>,
    pending: ReactNode = null
): ComponentType<P> & { preload: () => Promise<void> } => {
    let loaded: ComponentType<P> | undefined;

    const Screen = (props: P) => {
        const [screen, setScreen] = useState<{ Impl?: ComponentType<P>; failed?: boolean }>(
            () => ({
                Impl: loaded,
            })
        );
        useEffect(() => {
            if (screen.Impl) return;
            let gone = false;
            load().then(
                (component) => {
                    loaded = component;
                    if (!gone) setScreen({ Impl: component });
                },
                () => {
                    if (!gone) setScreen({ failed: true });
                }
            );
            return () => {
                gone = true;
            };
        }, [screen.Impl]);
        if (screen.failed) return createElement(Failed, props);
        return screen.Impl ? createElement(screen.Impl, props) : pending;
    };

    // Once this has resolved, the first draw is the screen itself. Never rejects: a failure is
    // met again at the draw.
    const preload = () =>
        load().then(
            (component) => {
                loaded = component;
            },
            () => {}
        );
    return Object.assign(Screen, { preload });
};

/** Fetches code a person is likely to ask for, once the first screen is over. */
export const preloadWhenIdle = (preload: () => unknown, delayMs = 5000): (() => void) => {
    const timer = window.setTimeout(() => {
        const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number })
            .requestIdleCallback;
        if (idle) idle(() => void preload());
        else void preload();
    }, delayMs);
    return () => window.clearTimeout(timer);
};
