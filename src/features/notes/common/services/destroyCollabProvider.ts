import type { HocuspocusProvider } from "@hocuspocus/provider";

/**
 * Take a provider down together with the socket it opened for itself (we pass it a `url`).
 * `provider.destroy()` only detaches: the socket stayed open, unauthenticated, until genos-collab
 * closed it 30 s later, and its check interval kept running (MIP-2897).
 */
export const destroyCollabProvider = (provider: HocuspocusProvider): void => {
    provider.destroy();
    provider.configuration.websocketProvider.destroy();
};
