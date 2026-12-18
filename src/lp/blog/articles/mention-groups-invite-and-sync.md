<!-- Generated from genos-docs/marketing/blog/mention-groups-invite-and-sync.md. Run npm run blog:sync; do not edit this copy directly. -->

![Settings, Mention groups: the groups @design, @engineering, @product and @quality, with the two members of @design listed](/lp/guide/en/blog-mention-groups.webp)

```flow
One @design group
Mention it in chat
Invite it to a project
Joins and leaves follow
```

A new designer starts. Someone adds them to the @design group so mentions reach them, then to the design project, the design chat and the team folder. That is four lists. If one is forgotten, the new designer misses the thread everyone else is in.

## Why it is hard

The same people are written down in several places, and each list ages on its own. Someone leaves and stays in a chat; someone joins and is missing from a project.

## How Genos helps

A mention group is a name such as @design. Type it in a chat message, a task comment or a task description and every member is notified. Team members, guests excepted, manage groups in Settings → Mention groups.

Where your team has group links turned on, the same group can also be invited to a place. In the **Add members** dialog of a project or a group chat, in the sharing of a My Note, and in a team folder's members, pick the group and choose how:

- **Keep in sync.** People who join the group later get in too. People who leave it lose the access that came only from it.
- **Add these N people now.** One time. Later changes to the group do not change the place.

Only a manager of the place can keep a group in sync; anyone else gets the one-time choice. A new multi-person direct message always uses the one-time choice.

Before you keep a group in sync, a box says who can change the group's members, because they will then also decide who gets into this place. Not what you want? **Add the people once instead** is one click.

## Who is in, and why

In a project's or a group chat's member list, a small line under a name says "via @design", and "also added by hand" if someone was added both ways. For the place's managers, a strip above the list reads "Synced with @design" with the number of people and **Unlink**.

Unlinking asks what happens to the people: **Keep everyone** as ordinary members, or **Remove the people @design brought in**. People who were also added by hand stay either way. If you take someone out of the place by hand, the group does not put them back.

## Who can change a group

A group has owners and managers. Settings → Mention groups shows **Who can change members**: anyone on the team, or only owners and managers. A group linked to a private place, or one that gives edit access, is locked to owners and managers, and the screen names the place that locks it when you can see that place. For a group's owners, a **Linked to** list shows where it is linked.

Guests do not see mention groups and are never added through one.

## What you get

- **One list to keep.** Change the group and the places that follow it change too.
- **A reason for every member.** "via @design" answers "why is this person here?"
- **A way out.** Unlink, and decide who stays.

If you have connected Claude (Core plan or above), it can do the same: list the groups, invite one to a project once or in sync, and manage group roles. See [Connect Claude without an API key](/blog/connect-claude-without-an-api-key). To share one item with another company, see [Share one thing with another company](/blog/cross-team-sharing-authorization).

## How to start

1. Open Settings → Mention groups, make @design and add its people.
2. Open a project, choose **Add members**, and pick the group.
3. Choose **Keep in sync** if the group should decide who is in, or **Add these N people now** if it should not.
