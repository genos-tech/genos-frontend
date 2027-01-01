// The whole English catalog. For tests and for typing the other locales ONLY: an
// app module that imports it puts every section back in the entry chunk.
import { en } from ".";
import { getMessages } from "../../getMessages";
import { loadLocale } from "../../localeLoaders";
import { withAiFacts } from "../../sections/aiFacts";
import { withDecisions } from "../../sections/decisions";
import { withDemoPage } from "../../sections/demoPage";
import { withFeaturesPage } from "../../sections/featuresPage";
import { withFirstSteps } from "../../sections/firstSteps";
import { withGenos } from "../../sections/genos";
import { withHuddle } from "../../sections/huddle";
import { withInbox } from "../../sections/inbox";
import { withSafety } from "../../sections/safety";
import { withSettings } from "../../sections/settings";
import { withTasks } from "../../sections/tasks";
import type { Locale } from "../../types";

const addAll = (messages: typeof en) =>
    withDecisions(
        withAiFacts(
            withDemoPage(
                withFeaturesPage(
                    withFirstSteps(
                        withGenos(
                            withHuddle(withInbox(withSafety(withSettings(withTasks(messages)))))
                        )
                    )
                )
            )
        )
    );

export const enFull = addAll(en);

/** `getMessages` with every section, for tests that compare against another locale. */
export const getFullMessages = (locale?: Locale) => addAll(getMessages(locale));

/** `loadLocale`, with every section. */
export const loadFullLocale = async (locale: Locale) => addAll(await loadLocale(locale));
