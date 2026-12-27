/**
 * The two dates of the texts about reports and blocks (MIP-3634): the terms, the privacy policy and
 * the community rules say the same ones. All three pages read them from here.
 *
 * Article 14 of the terms: an important change is told by email or in Genos with reasonable notice
 * and the day it takes effect. The notice is 7 days (the lawyer's answer of 2026-12-27). So when
 * the pages go out, or people are told, later than PUBLISHED_ON, move both: IN_FORCE_ON is at least
 * 7 days after the day people are told.
 */
export const PUBLISHED_ON_JA = "2026年12月27日";
export const PUBLISHED_ON_EN = "December 27, 2026";

export const IN_FORCE_ON_JA = "2027年1月3日";
export const IN_FORCE_ON_EN = "January 3, 2027";
