import { useMemo, type ReactNode } from "react";
import { Routes, useLocation } from "react-router-dom";

import { routeFor, splitJaPrefix } from "./seo/routes";

/**
 * `<Routes>` that also answers `/ja/<page>` (MIP-1749): the Japanese address of a public marketing
 * page. The router is given the location without the `/ja`, so every page is registered once, and
 * the page itself reads the prefix to open in Japanese (`useLpLang`). Only a public page gets this:
 * `/ja/signin` or `/ja/workspace` are not routes and fall through to the not-found page.
 */
export const LangPathRoutes = ({ children }: { children: ReactNode }) => {
    const location = useLocation();
    const shown = useMemo(() => {
        const { ja, path } = splitJaPrefix(location.pathname);
        return ja && routeFor(path) ? { ...location, pathname: path } : location;
    }, [location]);
    return <Routes location={shown}>{children}</Routes>;
};
