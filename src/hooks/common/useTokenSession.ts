import { useCallback } from "react";

import { accessTokenSessionKey } from "../../services/accessTokenExpiry";
import { useLatestRef } from "./useLatestRef";

/**
 * For a hook that needs the access token only to SEND requests (MIP-2780).
 *
 * The token is renewed about every 25 minutes, so an effect that lists it re-runs its whole load
 * each time. Read it with `getToken()` at the moment of sending (stable identity, always the latest
 * committed token) and key the load on `sessionKey`, which changes on sign-in, sign-out and an
 * account switch but not on a renewal.
 */
export const useTokenSession = (accessToken: string | null | undefined) => {
    const ref = useLatestRef(accessToken ?? null);
    const getToken = useCallback(() => ref.current, [ref]);
    return { getToken, sessionKey: accessTokenSessionKey(accessToken) };
};
