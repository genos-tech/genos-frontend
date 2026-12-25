// The `calendar` strings only the event form reads (`sections/calendarEventForm.ts`).
export const calendarEventForm = {
    attendees: {
        label: "Invite teammates",
        placeholder: "Search by name or email…",
        noResults: "No teammates match.",
        emptyState: "No one invited yet.",
        helperText:
            "Invitees see this event on their Google Calendar. We don't send Google email invites — the chat handles notifications.",
    },
    // Editing or deleting one occurrence of a series vs. the whole
    // thing. Always an explicit choice — guessing either way silently
    // does something the user did not ask for.
    scope: {
        label: "This is a repeating event",
        thisEvent: "This event",
        allEvents: "All events",
        editHelper: "Choose whether your change applies to this occurrence or the whole series.",
        seriesTimingNote:
            "Editing all events won't move the series — change the date on a single occurrence instead.",
    },
    target: {
        label: "Calendar",
        helperText: "Which calendar this event is created on.",
        readOnly: "You can't create events on this calendar.",
    },
};
