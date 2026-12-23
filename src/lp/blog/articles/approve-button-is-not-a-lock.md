<!-- Generated from genos-docs/marketing/blog/approve-button-is-not-a-lock.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
The agent wants to change something
Save the request and stop
A person approves
Claim the approval, then run it once
```

An AI agent wants to create a task. Your app shows a card: Approve or Reject. The person clicks Approve, the network is slow, and the browser sends the request again. How many tasks do you get?

In our first version the answer could be two. The button was there and the server checked it. It was still not enough.

## Stop the agent, do not keep it waiting

Let tools that only read run at once. Asking before every search makes an agent useless. Stop before any tool that changes something.

"Stop" should mean that nothing is left running. A person may answer in five seconds or tomorrow, from another tab. So when our agent reaches a write, the server:

1. saves the tool name and its exact arguments,
2. creates a one-time token for this approval,
3. marks the run as waiting and ends the response.

When the answer arrives, any server can load the saved run and continue. If the answer is no, the agent is told so and can suggest something else.

## The bug: checking is not claiming

Our first version read the run, checked that it was waiting and that the token matched, and then saved it as running. Two requests can both read the row before either one saves. Both see "waiting". Both run the write.

This program shows it with nothing but Python:

```python
import sqlite3
import tempfile
import threading
from pathlib import Path


def check_then_save(db, barrier):
    (status,) = db.execute("SELECT status FROM runs WHERE id = 1").fetchone()
    barrier.wait()  # both requests have now read the row
    if status != "waiting":
        return False
    db.execute("UPDATE runs SET status = 'running' WHERE id = 1")
    db.commit()
    return True


def claim_in_one_update(db, barrier):
    db.execute("SELECT status FROM runs WHERE id = 1").fetchone()
    barrier.wait()
    claimed = db.execute(
        "UPDATE runs SET status = 'running' WHERE id = 1 AND status = 'waiting'"
    ).rowcount
    db.commit()
    return claimed == 1


def two_clicks(approve):
    path = Path(tempfile.mkdtemp()) / "demo.db"
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE runs (id INTEGER, status TEXT)")
    db.execute("INSERT INTO runs VALUES (1, 'waiting')")
    db.commit()

    created = []
    barrier = threading.Barrier(2)

    def click():
        connection = sqlite3.connect(path, timeout=10)
        if approve(connection, barrier):
            created.append("task")  # the approved write

    clicks = [threading.Thread(target=click) for _ in range(2)]
    for thread in clicks:
        thread.start()
    for thread in clicks:
        thread.join()
    return len(created)


print("check, then save:    tasks created =", two_clicks(check_then_save))
print("claim in one update: tasks created =", two_clicks(claim_in_one_update))
```

It prints:

```text
check, then save:    tasks created = 2
claim in one update: tasks created = 1
```

The barrier forces the bad timing, so you see it every time. In production it would be rare, which makes it harder to notice.

## The fix: let the database pick one winner

Put the check inside the update. The database changes the row only if it is still waiting, and tells you how many rows it changed. One means you won. Zero means somebody else did, so do nothing and say the approval was already used.

In Django it looks like this:

```python
claimed = AgentRun.objects.filter(
    run_id=run.run_id,
    status="awaiting_approval",
    pending_approval_token=token,
).update(pending_approval_token=None, status="running")

if claimed != 1:
    return already_used()
```

We save the person's decision in the same transaction. If that save fails, the claim is undone too, and the same click can be tried again.

## Four more things an approval must get right

- **Run what was saved, not what the browser sends.** The approval request carries the run, the token and the decision, never the tool to run. If people may edit a proposal, check each edited field on the server.
- **Check permission again.** Days may have passed. Is this the person who started the run? Are they still in the team? Approval says "I want this", not "I am allowed to".
- **Let approvals expire.** An old card may describe work that has changed since. Ours expire after 7 days.
- **Show the change, not the function call.** "Update 14 tasks, allow?" cannot be judged. Show old and new values, or the whole plan as a tree. Ask once for the plan: after ten dialogs, people stop reading.

## What this does not solve

Claiming the approval once does not make the write itself happen exactly once. If the server crashes after the claim, the write may not have run. If it calls another service and the reply is lost, the change may exist there without you knowing. For calls like that, send an idempotency key when the service supports one, or look for the result before you try again.

## Test the bad timing on purpose

A test that clicks twice in a row passes with the broken code, because the second click sees the saved status. Make both requests read the row first, then let them continue. We do this with a barrier, as in the program above, and count how often the write ran.

_We built this for the AI inside [Genos](https://genosai.dev), a workspace for chat, tasks and notes, which [asks before it changes anything](/blog/ai-should-ask-before-it-acts). A Claude you connect to Genos yourself works differently: it writes at once, within the access you gave it. Drafted with AI assistance; the program was run before publishing._
