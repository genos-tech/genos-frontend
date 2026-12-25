/** Huddles: the line at the top, the full view and what they say (MIP-3532). The headset in a chat
 *  header is in `chat.huddle`: it is on the first screen, this is fetched when a huddle opens. */
export const huddle = {
    region: "Huddle in {chat}",
    controls: {
        mute: "Mute",
        unmute: "Unmute",
        cameraOn: "Turn camera on",
        cameraOff: "Turn camera off",
        share: "Share screen",
        stopShare: "Stop sharing",
        openFull: "Open full view",
        closeFull: "Back to Genos",
        leave: "Leave",
    },
    people: {
        you: "You",
        someone: "Someone",
        muted: "{name}, microphone off",
        speaking: "{name} is speaking",
        screenOf: "{name}'s screen",
        youShare: "You are sharing your screen",
        inHuddle: "{count, plural, one {# person} other {# people}} in this huddle",
    },
    messages: {
        connecting: "Connecting…",
        alone: "Only you are here. Ends in {minutes} min",
        stay: "Stay",
        stayFailed: "Couldn't keep the call open. Try again.",
        lost: "Connection lost. Reconnecting…",
        lostStopped: "Connection lost.",
        rejoin: "Rejoin",
        moved: "This huddle is on your other device",
        moveHere: "Move it here",
        soundBlocked: "Your browser keeps the sound off",
        soundOn: "Turn on sound",
        howToAllow: "How to allow",
        tryAgain: "Try again",
        close: "Close message",
    },
    problems: {
        microphone: {
            blocked: "Genos can't use your microphone",
            missing: "No microphone found",
            busy: "Another app is using your microphone",
            other: "Your microphone did not start",
        },
        camera: {
            blocked: "Genos can't use your camera",
            missing: "No camera found",
            busy: "Another app is using your camera",
            other: "Your camera did not start",
        },
        screen: {
            blocked: "Your screen was not shared",
            missing: "Your screen was not shared",
            busy: "Your screen was not shared",
            other: "Your screen was not shared",
        },
    },
    allow: {
        title: "Allow the microphone and camera",
        intro: "You hear the others already. To be heard or seen:",
        done: "Done, try again",
        chrome: {
            open: "Click the icon at the start of the address bar.",
            allow: "Turn on Microphone and Camera.",
        },
        firefox: {
            open: "Click the crossed-out microphone or camera in the address bar.",
            allow: "Remove the block with the ×.",
        },
        safari: {
            open: "In the menu bar, open Safari, then Settings for This Website.",
            allow: "Set Microphone and Camera to Allow.",
        },
        ios: {
            open: "Open the Settings app, then Apps, then your browser.",
            allow: "Turn on Microphone and Camera.",
        },
        desktop: {
            open: "Open your computer's privacy settings for the microphone and camera.",
            allow: "Turn on Genos, then try again. Not listed there? Update the Genos app.",
        },
        system: "Still blocked? Your computer or phone can block the browser in its own privacy settings.",
    },
    over: {
        ended: "The huddle ended.",
        notConnected: "Couldn't connect to the call. Try another network.",
        removed:
            "You were taken out of the huddle. If you are still in the chat, you can join again.",
        alone: "The huddle ended: you were alone for 10 minutes.",
    },
    refused: {
        huddle_full: "This huddle is full.",
        huddles_unavailable: "Huddles do not work right now. Try again in a minute.",
        huddle_minutes_used:
            "Your team has used its huddle minutes for this month. New minutes come on the 1st.",
        huddle_total_minutes_used:
            "Huddles are used up for this month. New minutes come on the 1st.",
        huddle_not_in_plan: "Your team's plan does not include huddles.",
        huddle_ended: "This huddle just ended. Click the headset to start a new one.",
        huddle_demo: "Huddles are not available in the demo.",
        self_chat: "A huddle needs somebody else in the chat.",
        archived: "This chat is archived. Restore it to start a huddle.",
        not_in_chat: "You are no longer in this chat.",
        too_many_tries: "Too many tries. Wait a minute, then try again.",
        unreachable: "Genos can't be reached. Check your connection, then try again.",
        failed: "The huddle did not open. Try again.",
    },
} as const;
