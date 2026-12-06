import type { Server } from "node:http";

export function routeKey(pathname: string): string | null;
export function pickPage(
    pages: Map<string, Buffer>,
    pathname: string,
    search: string
): Buffer | null;
export function createSpaServer(distDir: string): Server;
export function preferredLocale(search: string, acceptLanguage: string | undefined): string;
export const APP_ROUTES: string[];
export const APP_PREFIXES: string[];
export function isKnownRoute(pathname: string, manifestPages: Map<string, Buffer>): boolean;
