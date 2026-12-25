---
id: security
title: Security and sign-in
settings: [security, account, developer]
---

## Block a person

Open the person's profile, then … beside **Send DM** > **Block…**. If you don't see it, blocking is not turned on in your Genos yet.

- You get no direct messages, calls, mentions or notifications from them.
- What they say in a shared chat, or in a comment, is folded into one line. Choose **Show** to read it, **Hide** to fold it again. Their reactions don't show.
- In your direct chat with them, the text box gives way to **You blocked …** and an **Unblock** button, so nothing is sent by mistake. The messages already there stay.
- They aren't told, and you still share projects and group chats.
- To take it back, choose **Unblock** in the same menu, or in Settings > **Security** > **Blocked people**, which lists everyone you blocked.

## Allowed words

The word filter stops a short list of the worst words. The team's owner and editors can allow one for their team: Settings > **Security** > **Allowed words**, type the word or phrase and choose **Allow**. Choose the × on a word to take it back. Members don't see this list. If you don't see it as an owner or editor, the filter is not turned on in your Genos yet.

## Passkeys

A passkey lets you sign in with Face ID, Touch ID, a fingerprint or your device PIN instead of a password. It stays on your device and can't be phished. Settings > **Security** > **Passkeys** lists yours. If you don't see a **Passkeys** section there, passkeys are not available yet.

- **Sign in:** on the sign-in page choose **Sign in with a passkey**, or pick your passkey when your browser suggests it in the email field. No password or 6-digit code is asked. On a computer without your passkey, the browser can show a QR code to scan with your phone (keep Bluetooth on for both).
- **As the second step:** if two-step verification is on and you type your password, choose **Use a passkey instead** of the 6-digit code.
- **Add one:** choose **Add a passkey**, confirm it's you if Genos asks (your password, or a passkey you already have), and follow your browser. It can save the passkey on this device, in a password manager, on a security key, or on your phone by scanning a QR code. You can name it right away. A person can have up to 20.
- **Rename or remove:** use the menu at the end of the passkey's row. Removing it stops it from signing in. A device that is already signed in stays signed in; if your account has a password, resetting it signs every device out. Also delete the passkey from the device's saved passwords.
- **Synced** means your password manager makes it available on your other devices too.
- A paused passkey that looked copied: remove it and add it again.
- After you reset your password, a passkey added in the 7 days before is paused. If you added it, choose **Confirm** on its row and enter your new password. If not, remove it.
- Genos emails you when a passkey is added, removed or paused.
- If you sign in with Google or GitHub, you have no password to confirm. Genos asks for a passkey you already have. If you have none yet, sign out, sign in again and add the passkey within 5 minutes.
- If your browser can't create passkeys, use Safari, Chrome or Edge.

## Signed-in phones

Settings > **Security** > **Signed-in phones** lists the phones where you are signed in to the Genos app, with when each one signed in and when it was last used. The app is not available to download yet.

- **Sign out one phone:** choose **Sign out** on its row.
- **Sign out all of them:** choose **Sign out all phones** (shown when there is more than one). The browser you are using stays signed in.
- Genos asks you to confirm it's you first. The phone shows the sign-in screen the next time it goes online, within 30 minutes.
- Genos does not store the phone's name. Tell two phones apart by when they signed in and were last used.
- A phone you don't use for a long time is signed out by itself.
- This list is about the phone app only. It does not show browsers.

## Two-step verification

Two-step verification makes Genos ask for a 6-digit code from an authenticator app after your password. A stolen or guessed password alone can no longer open your account.

- It applies when you sign in with your email and password. If you sign in with Google or GitHub, turn on two-step verification in that account instead. There is nothing to set up in Genos.
- It is off until you turn it on.

To turn it on:

1. Open Settings > **Security** and choose **Turn on**.
2. Enter your password.
3. Scan the QR code with an authenticator app (Google Authenticator, 1Password, Authy or any app that makes 6-digit codes). If you can't scan it, type the setup key into the app.
4. Enter the 6-digit code the app shows. The code changes every 30 seconds.
5. Save your 10 recovery codes (**Copy all** or **Download**), confirm with "I have saved these codes", and choose **Done**. They are shown only this once. Keep them apart from your password.

When you sign in with your password, enter the code from the app, or use a passkey if you have one. If you don't have your phone, choose **Use a recovery code**. Each recovery code works once. Settings > **Security** shows how many are left. **Get new recovery codes** replaces the whole set, and the old codes stop working.

**Turn off**, **Turn on** and **Get new recovery codes** all ask for your password.

After 5 wrong codes in a row (a passkey that fails at this step counts too), the account is locked for 15 minutes. Each further wrong code makes the wait longer, up to 24 hours.

## If you lose your phone

If you were signed in to the Genos app on it, sign it out in Settings > **Security** > **Signed-in phones**.

If your phone held a passkey, sign in another way and remove that passkey in Settings > **Security**. A synced passkey is also available on a new phone that uses the same password manager.

If you use two-step verification:

1. Sign in with your password, then choose **Use a recovery code** and enter one of your codes.
2. Open Settings > **Security**, choose **Turn off**, then **Turn on** again with your new phone.
3. Save the new recovery codes.

If you have lost your recovery codes too, email genos.support@genosai.dev. Support checks that the account is yours before turning two-step verification off. Then you sign in with your password and can set it up again.

## Your password is asked again

Before you add an API key or a webhook, connect an AI app, give a connected app more access, re-enable a paused key or app, sign out a phone, or download your data, Genos asks you to confirm it's you with your password, or with a passkey if you have one. After that it does not ask again for 10 minutes. Accounts that sign in with Google or GitHub have no password: where passkeys are available they use a passkey or sign in again, and otherwise they are not asked.

Genos also emails the address you signed up with whenever an API key, a webhook or an AI-app connection is created on your account.

## Password and email

- There is no way to change your password while signed in. Sign out, choose **Forgot password?** on the sign-in page, and use the link in the email. This works only for accounts that sign in with email and password.
- Resetting your password signs you out everywhere. It also ends your connected AI apps and your API keys. Reconnect your apps and create new keys when you need them.
- Resetting your password does not remove your passkeys. If you have any, the reset email says how many, so you can check them.
- Your email address cannot be changed in the app.

## See what happened

- **New sign-in email:** when somebody signs in to your account from a browser Genos has not seen for it before, you get an email with the browser and the time. A new sign-in to the Genos app on a phone sends one too: it says that it was the app on a phone, and when. Your account's very first sign-in sends none. If it wasn't you, reset your password.
- **Your security activity** (Settings > **Account**): your recent sign-ins, sign-outs, data exports, connected accounts and API keys, plus failed attempts to sign in to your account. If something there wasn't you, reset your password.
- **Security log** (Settings > **Developer**, team owner only): sensitive changes to the team, newest first: members joining and leaving, role and ownership changes, invites, API keys, webhooks and alerts. Entries are kept for 365 days.

## Export or delete your account

- **Export your data** (Settings > **Account** > **Download my data**): a JSON file of everything you created: your profile, notes, to-dos, tasks, messages and comments. Genos asks for your password first, and emails you that the file was downloaded. Team content written by other people is not included.
- **Delete your account** (Settings > **Account** > **Delete account**): type DELETE, and your password if your account has one. Your name, email and profile are erased and you are signed out everywhere. Your private notes, to-dos and AI history are deleted. Teams where you were the last member are closed. Work you did with teammates stays in their workspace, shown as "Deleted user". This cannot be undone.
- You cannot delete your account while you own a team that has other members. Transfer ownership from each team's profile first. To leave one team and keep the rest, use **Your teams** in Settings > **Account**.
