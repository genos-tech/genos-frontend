import type { Server } from "node:http";

export function routeKey(pathname: string): string | null;
export function pickPage(
    pages: Map<string, Buffer>,
    pathname: string,
    search: string
): Buffer | null;
export function jaPath(key: string): string;
export function resolveJaPath(
    pages: Map<string, Buffer>,
    pathname: string
): { page: Buffer | null } | { to: string } | null;
export function langParamRedirect(
    pages: Map<string, Buffer>,
    pathname: string,
    search: string
): string | null;
export function parseRange(
    header: string | undefined,
    size: number
): { start: number; end: number } | "bad" | null;
export function createSpaServer(
    distDir: string,
    options?: { log?: (line: string) => void }
): Server;
export function visitLine(
    pathname: string,
    search: string,
    userAgent: string | undefined
): string | null;
export function preferredLocale(search: string, acceptLanguage: string | undefined): string;
export const APP_ROUTES: string[];
export const APP_PREFIXES: string[];
export function isKnownRoute(pathname: string, manifestPages: Map<string, Buffer>): boolean;
export declare const DESKTOP_FILES: string[];
