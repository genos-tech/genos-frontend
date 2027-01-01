---
id: notifications
title: Notifications: in-app, push, and email
settings: [notifications, notifications.master, notifications.quietHours, notifications.linkedApp, notifications.openLinksInApp, notifications.group, notifications.category, notifications.email, notifications.emailCategory, notifications.mutedChat, notifications.mutedItem]
---

## The three channels

- **In-app:** your Inbox, plus a toast while Genos is the window you are working in.
- **Push:** one desktop or phone notification when you are working in another window or tab, or Genos is closed, also when Genos is still visible at the side. It goes away by itself and stays in your computer's list of notifications. Allow it next to "Browser permission" in Settings > Notifications. The device you are using Genos on does not get a push for news it already shows, but your other devices still do (for your iPhone, see below). On an iPhone, notifications work only after you add Genos to your Home Screen.
- **Email:** for when you are away. Genos waits until you have been away for a while, then sends one email with what you missed, not one email per event. Anything you read in the app before then is left out. Email is sent only when your Genos has email turned on.

## What shows where

| Where         | While you work in Genos                                                               | While you work somewhere else                   |
| ------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| This computer | A small message inside Genos                                                          | One notification from your computer             |
| Your phone    | iPhone: nothing, except calls and reminders (see below). Other phones: a notification | A notification                                  |
| Email         | Nothing                                                                               | One email, after you have been away for a while |

This is the same for chats, replies, mentions, task comments, new Inbox items and, once you turn them on, reactions. The small message is left out when what is new is already on your screen. If you were away for more than a few minutes, new Inbox items are in the list without a message.

**Your iPhone while you work on a computer:** While you work in Genos on a computer, your iPhone stays quiet: only calls and reminders come through, and everything else starts again when you leave Genos. News from your other teams shows on the computer too, so your iPhone stays quiet for it. From a team that only shares a chat or a project with you, mentions, comments, reactions and Inbox items still come through. After 3 minutes without a key, the mouse or a touch on the computer, you count as away, until you move again. In a huddle, or while a video or sound plays in Genos, you do not. This works on a Mac, a Windows or Linux computer and a Chromebook.

## Settings > Notifications

- **Web notifications:** the main switch. When it is off, no category notifies you, and that includes email.
- **Pause notifications:** silences in-app, push and email notifications. Pause For 30 minutes, For 1 hour, For 2 hours, Until tomorrow, Until next week, or pick a date and time. Under On a schedule you can pause every day during set hours, for example 17:00 to 09:00. While you are paused, others see a moon on your avatar. The status menu on your avatar also has quick pause choices.
- **Genos app on this computer:** shown in a browser if you also have the Genos app for Mac. Choose "Use the app" and allow the browser to open Genos. From then on the app shows your notifications and this browser stays quiet while the app runs, so you get each one once. When the app is not running, the browser shows them again by itself. Your other devices are not affected. "Undo" is in the same place, in the browser and in the app. After you sign out of either of them, link them again.
- **Open Genos links in the app:** under the row above once this browser is linked, and on from then. A link to one task, milestone, note, chat, message or comment that you click in another program (mail, Slack, a terminal) is handed to the Mac app while the app runs. The browser then shows a short page that says the link is opening in the app, and loads nothing else. "Open in the app" asks the app again: use it if the app did not come up, as Chrome opens it only once until you click or type in a page. "Use the browser instead" shows the page in the browser. The browser may first ask whether it may open Genos. Links you click inside Genos stay in the browser, and so do a reload, Back, the plain workspace address and phones. An address of one item that you type, paste or open from a bookmark in a new tab cannot be told apart from a clicked link, so it goes to the app too. The app counts as running only while its own notifications are on. This browser remembers the switch.
- **Groups:** Chats, Thread replies, Mentions, Task comments, Reactions, Inbox, and What my AI apps do. Each group has its own switch, and some open to finer switches:
    - Mentions: one switch for each place you can be mentioned (chat message, thread reply, task description, task comment, My Notes, task note, chat note). When your own AI app mentions you, the message names the app, for example "Claude mentioned you".
    - Task comments: Task closed. It covers the push and the pop-up you get when someone else closes a task you are assigned or reported. With it off, the entry still appears in your Activity feed.
    - Reactions: when someone reacts to your message. Off until you turn it on, for the message inside Genos and the push together. Either way, the reaction appears in your Activity feed.
    - Inbox: requests and notices, AI answer ready (an AI answer finished after you closed its window), Message reminders, To-do reminders and Task reminders. If you turn a reminder switch off, the reminder still appears in your Inbox, just without a notification.
    - What my AI apps do: what AI apps connected to Genos (for example Claude) do for you. By default you are alerted only for risky actions: deletes, changes to who can open a note or who is in a project, many refused requests, a new app or API key connected, and changes to 10 or more items at once. You can turn on alerts for other actions too.
- **Email notifications:** a separate switch for email, with its own categories. These are on by default: Mentions in chat, Mentions in threads, Mentions in tasks, Mentions in notes, Thread replies, Task comments, and Requests & notices. Being assigned a task also emails you. "Every chat message" and "Reactions" are off by default. A finished AI answer is never emailed. If you turn off a group above, its emails stop too.
- **Muted chats** and **Muted items:** everything you have muted, with an Unmute button for each.

## Muting one conversation or item

- To mute a chat, click the bell in the chat header.
- To mute one thread, task or note, use its header or its ⋮ menu.

## Unsubscribing from email

Every notification email has an unsubscribe link. It turns email notifications off. You can turn them back on in Settings > Notifications.

The old daily email digest and the 8am Inbox digest no longer exist. For a regular summary, set up a Genos Assist Schedule in Settings > Genos (Core and above).
