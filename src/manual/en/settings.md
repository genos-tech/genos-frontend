---
id: settings
title: Settings: every option, and where to find it
settings: [general, general.theme, general.colorTheme, general.density, general.language, general.sidebar, general.shareUsage, planUsage, aiApps, aiCreditUsage, chat, chat.messageLayout, chat.quickReactions, chat.doubleClickTodo, tasks, tasks.quickAddRequiredFields, tasks.autoCloseOnPrMerge, tasks.autoSyncCalendar, huddles, huddles.joinMicrophone, huddles.joinCamera, huddles.preview, huddles.noiseRemoval, huddles.microphone, huddles.camera, huddles.background, huddles.videoQuality, huddles.speaker, huddles.ring, huddles.ringSound, huddles.groupNotice, mentionGroups, mentionGroups.membersPolicy, customEmoji, shortcuts, security, account, integrations, developer]
---

## Opening Settings

Click your picture at the bottom of the left sidebar, then Settings. On a phone, tap More, then Settings. Settings opens on top of what you were doing, so you do not lose your place. It has 16 tabs, in this order: General, Plan & Usage, AI apps, AI credit usage, Genos, Chat, Tasks, Notifications, Huddles (only when your Genos has huddles turned on), Mention groups, Custom emoji, Shortcuts, Security, Account, Integrations, Developer. The "Settings A-Z" page of this manual lists every setting with who can change it, the plan it needs and its default.

## General

- **Appearance:** Theme (Light, Dark or System; System follows your device and changes with it), Color theme (the accent color), and Density (row height in lists and tables).
- **Language:** English, 日本語, Español, Français, 中文, हिन्दी or العربية. Genos also answers you in this language. Text that is not translated yet appears in English.
- **Sidebar:** show or hide Inbox, Chats, Tasks, Notes and To-Do in the left sidebar. Genos is always shown. This syncs across your devices.
- **Privacy & analytics:** Share usage data. It is off until you accept.

## Plan & Usage

Your plan, how much of each limit you have left, and buttons to upgrade, switch or cancel your plan or open Manage billing. Only the team owner sees the Team plan section (per-seat billing for the whole team). Where offered, you can buy one-off credit packs here. Bought credits never expire.

## AI apps

Connect Claude, ChatGPT or another AI app (Connect your AI, from Core up), and see the apps connected to your account (Connected apps): change what each may do, or revoke it. See the Connecting page of this manual.

## AI credit usage

Your own AI credits: how many are left, what you used this month, which jobs used them, and recent charges. If your plan counts daily AI requests instead of credits, this tab says so.

## Genos

Settings for the AI (the tab was called Spotlight before):

- AI model (or Effort)
- Genos answers (AI answers and Web search)
- How much Genos writes
- Genos Assist Schedules
- What Genos remembers
- Skills

The Skills card appears only when your Genos has Skills turned on. See the Genos AI page of this manual for what each one does.

## Chat

- **Message layout:** Bubble or Compact.
- **Quick reactions:** your three one-click emoji.
- **Message actions:** pin up to 4 actions to the hover toolbar of messages. The rest stay in the … menu.
- **Double-click action:** whether double-clicking a message adds it to your To-Do list.

## Tasks

- **Quick task creation:** whether the quick-add row in the task table requires the project's required fields.
- **Auto-close on PR merge:** close your tasks when their pull request merges. This needs GitHub connected.
- **Auto-sync to Google Calendar:** add your tasks that have due dates to Google Calendar as all-day events, and Sync existing tasks now. This needs Google Calendar connected.

## Notifications

The main switch, Pause notifications, browser permission, notification groups, Email notifications, and your muted chats and items. See the Notifications page of this manual.

## Huddles

Only when your Genos has huddles turned on. Not in the phone app.

- **Joining:** join with your microphone on (on by default) and with your camera on (off by default). Starting a huddle always opens a window first, with your picture, your voice level, a speaker test, your devices, the background and the video quality, and **Start** and **Cancel**. **Check before you join** (on by default) opens the same window when you join one. **Remove background noise** (on by default).
- **Microphone, camera and speaker:** pick a device and test it: a level bar for the microphone, your picture for the camera, a test sound for the speaker. **Video quality** sets what your camera sends: Low (360p), Standard (720p, the default) or High (1080p, which uses the most data). The choices are kept on this computer, and a change counts from your next huddle. The speaker is used in calls; the ring plays on the computer's default speaker. Safari does not let a page pick the speaker.
- **In a call:** the arrow beside the microphone or camera button in the call window changes the device at once; on a phone the lists are under **More**. While muted, with the call window or the mini window shown, hold Space to talk. Alt+Shift+M mutes and unmutes, Alt+Shift+V turns the camera on and off (on a Mac, Option and Shift). The call window also has reactions and Raise hand: only the people in the call see them, and they are not saved.
- **Background** (None by default) is what the others see behind you in your camera's picture: your room, your room blurred, or one of four pictures (Bookshelves, Window, Hills at dusk, Soft colors). It is worked out on your computer: no picture of you goes to another service. It applies at once, also in a running huddle, and the window before a huddle has the same list. In a running call it is in the list beside the camera button, or under **More** on a phone. Where the browser cannot do it, the list says so. If a background does not start, your picture is not sent: choose None to use your camera.
- **Ringing and notices:** ring when someone calls you in a direct message, the ring sound (Chime, Bell or Pulse), and a notice when a huddle starts in a group or channel. With the ring off, the call still shows in Genos, with no sound and no notification. After you choose **Not now** on a call, or leave 3 calls from one person unanswered within 10 minutes, that person's calls in that chat show quietly for 10 minutes: no sound and no ringing, and you can still join. Turning notifications, or chat notifications, off turns these off too.
- **Live captions** are coming, as a paid plan feature. They cannot be turned on yet.

## Mention groups and Custom emoji

- **Mention groups:** a name such as @design that notifies every member of the group when it is mentioned in chat, task comments or task descriptions. When your team has group links turned on, a group also has owners and managers, a **Who can change members** setting (Anyone on the team, or Owners and managers; it is locked to Owners and managers while the group is linked to a private place) and a **Linked to** list of the projects, chats, notes and folders it keeps in sync, each with an Unlink button.
- **Custom emoji:** your team's own emoji. Names use a-z, 0-9, \_, + and -, up to 50 characters. Files must be .png, .jpg, .gif, .webp or .svg, up to 512 KB. Anyone on the team can add one. Only the person who uploaded an emoji can delete it.

## Shortcuts

A list of the keyboard shortcuts. You can change quick ask, the seven letter shortcuts and closing a note tab: select a shortcut's keys, press Ctrl and Cmd (Ctrl and Alt on Windows/Linux) with a letter or number, and reset it any time. The rest are fixed. See the Keyboard shortcuts page of this manual.

## Security

Two-step verification. When it is on, Genos asks for a 6-digit code from an authenticator app after your password. You get recovery codes for when you lose your phone. It applies to email-and-password sign-in. If you sign in with Google or GitHub, turn on two-step verification in that account instead. See the Security and sign-in page of this manual.

## Account

- **Export your data:** download what you created as a JSON file.
- **Your security activity:** your recent sign-ins, sign-outs, data exports, connected accounts and API keys, plus failed attempts to sign in to your account.
- **Your teams:** leave a team. If you own the team, transfer ownership from its profile first.
- **AI in Genos** (only in the Genos app on a phone, and only where the app asks first): whether what you ask AI to do may be sent to the AI providers. Turn it off and the app's AI features stop until you allow them again, and AI in your scheduled reports is turned off; everything else works.
- **Privacy Policy** and **Terms of Service** (only in the Genos app on a phone): open the two pages.
- **Delete your account:** type DELETE (and your password, if your account has one). Genos will not delete your account while you own a team that has other members.

## Integrations

Connect Google (for Google Calendar) and GitHub, and choose which repositories Genos can see. The tab is there only when integrations are turned on in your Genos.

## Developer

Personal API keys. Creating a key asks for your password again. To connect Claude or ChatGPT you need no key: use the AI apps tab. Team owners and editors also see team keys, connected AI apps and webhooks. Owners also see AI app use and the Security log. Webhooks are not included on Free. See the Connecting page of this manual.

## Your profile (not part of Settings)

Click your picture at the bottom left and choose My profile to change your picture, name, job title and status. The status menu on your picture there also lets you pause notifications or choose Set Always Offline.

## Things people look for that aren't there

- Changing your password while signed in: there is no screen for this. Use the forgotten-password link on the sign-in page.
- Changing your email address: not available in the app.
- A time zone picker: Genos reads your time zone from your device. You can see it under Settings > Genos > What Genos remembers > Settings Genos uses.
- Task table columns and sorting: these are in the task table's own column settings, not in Settings.
