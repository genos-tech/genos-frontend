<!-- Generated from genos-docs/marketing/blog/one-failed-cache-write-can-silence-yjs.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
The local cache throws once
Yjs skips the server sync
Every later edit stays in this tab
```

A user opens a form, types a description and presses Create. The task is saved. The description is empty.

We hit this in an editor built on Yjs, with a local copy in IndexedDB (`y-indexeddb`) and a server connection (Hocuspocus). The text was on the screen the whole time. It never left the browser tab, because the local copy had failed, and that one failure silenced the document.

## Reproduce it in Node

Both the cache and the server sync listen to the document's `update` event. The cache is created first, so it runs first. This stands in for a cache whose database has been closed:

```js
import * as Y from "yjs";

const run = (guarded) => {
    const doc = new Y.Doc();
    const body = doc.getText("body");
    const count = { cache: 0, server: 0, editor: 0 };

    const save = () => {
        count.cache += 1;
        throw new Error("The database connection is closing.");
    };
    const safeSave = () => {
        try {
            save();
        } catch {
            doc.off("update", safeSave);
        }
    };

    body.observe(() => (count.editor += 1));
    doc.on("update", guarded ? safeSave : save); // the cache registers first
    doc.on("update", () => (count.server += 1)); // the server sync registers second

    for (const letter of "hello") {
        try {
            body.insert(body.length, letter);
        } catch (error) {
            console.log("  thrown:", error.message);
        }
    }
    console.log({ guarded, text: body.toString(), ...count });
};

run(false);
run(true);
```

With Yjs 13.6.33 it prints:

```text
  thrown: The database connection is closing.
{ guarded: false, text: 'hello', cache: 1, server: 0, editor: 1 }
{ guarded: true, text: 'hello', cache: 1, server: 5, editor: 5 }
```

Look at the first result. All five letters are in the document, so the text looks fine. The server got none of them. And there was only **one** error, not five: after it, the document went quiet.

We also ran it in Chromium 148 with the real `y-indexeddb`, and deleted its database while the document was open. The result was the same: one `InvalidStateError`, then nothing reached the server.

## Why one exception is enough

Yjs keeps a list of transactions whose listeners still have to be called, and empties it after the `update` event has been sent. If a listener throws, that line is never reached and the old transaction stays at the front of the list. Yjs only calls listeners when the transaction that just ended is the first one in the list. From then on it never is.

So no listener on that document runs again: not the server sync, and not the observers an editor relies on. You can read this in `transact` and `cleanupTransactions` in [Yjs's Transaction.js](https://github.com/yjs/yjs/blob/v13.6.33/src/utils/Transaction.js).

## Why our database was closed

We caused that part ourselves. A cleanup job deleted local databases for documents that no longer existed, and decided that by looking at a list of saved tasks. A task somebody was still writing was not on the list yet, so its database was deleted while it was open. The next write threw.

## Two fixes, because one is not enough

**1. Do not delete what is in use.** Each editor registers its document when it opens and removes it when it closes. The cleanup skips registered documents. Use a counter, not a true or false flag: two panes can show the same document, and closing one must not mark it as closed.

**2. Never let the cache throw into Yjs.** A full disk or a browser bug can still make a write fail. We replace the library's listener with one that catches the error and removes itself:

```ts
const persistence = new IndexeddbPersistence(name, doc);
const store = persistence._storeUpdate;

const guarded = (update: Uint8Array, origin: unknown) => {
    try {
        store(update, origin);
    } catch (error) {
        doc.off("update", guarded);
        console.error("Local cache detached", error);
    }
};

doc.off("update", store);
doc.on("update", guarded);
persistence._storeUpdate = guarded; // destroy() removes whatever is stored here
```

Removing the listener is deliberate: a closed connection does not come back, so retrying on every letter only fills the console.

## What this costs

- `_storeUpdate` is internal to `y-indexeddb` (9.0.12 here). An update can break this, so cover it with a test that makes the write fail and checks that a later listener still runs.
- After a failure there is no local copy for that session. If the network drops too, those edits can be lost.
- Our register of open documents lives in one browser tab. It does not protect a document that is open in another one.

## The rule we kept

Order your guarantees: the document in memory first, then the server, then the cache. A failure in the last one may slow you down. It must never stop the first two.

If you use Yjs, check every `update` listener you did not write yourself, and ask what happens when it throws.

_We fixed this while building [Genos](https://genosai.dev), a workspace for chat, tasks and notes. Drafted with AI assistance; both tests were run before publishing._
