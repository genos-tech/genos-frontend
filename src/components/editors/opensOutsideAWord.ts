import type { SuggestionMenuOptions } from "@blocknote/core/extensions";

/**
 * For the `/` and `:` menus of a box whose Enter or Cmd/Ctrl+Enter sends. Right after a Latin
 * letter, a digit or ASCII punctuation the character is part of a word, a time, an address or
 * code ("and/or", "10:30", "std::"), and a menu opened there takes the send key (MIP-3759,
 * MIP-3766). After a space, at the start of a line and after text written without spaces
 * (Japanese) the menu opens.
 */
export const opensOutsideAWord: SuggestionMenuOptions["shouldOpen"] = (tr) =>
    !/[!-~\p{Script=Latin}]$/u.test(tr.selection.$from.nodeBefore?.text ?? "");
