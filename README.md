# Tree Hole

Tree Hole is a responsive, browser-local journal. Write a plain-text entry, find it in history, and reopen it to edit or delete it. History shows the newest creations first, even after an older entry is edited.

## Local development

Use Node.js 24 or Node.js 22.13 or later in the 22 series. From this directory, install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To check the phone layout, use your browser’s device emulation. To try it on a phone on the same local network, run `npm run dev -- --host 0.0.0.0` and open the network address that Vite prints. The phone and desktop each have their own journal.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

The browser tests build the app and serve it on port 4175. They run in desktop Chromium and Chromium with a Pixel 7 touch viewport. To use an existing Chromium installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path.

A fresh source copy passed `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build`, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm test` on Node.js 24. All 12 browser checks passed.

## Smoke check

1. Open Tree Hole in a fresh browser profile. History should say **No entries yet**.
2. Enter the synthetic text `A quiet morning.` and `A second line.` on separate lines. Select **Save entry**.
3. Reload and open the note from history. Both lines should still be there. Select **Edit entry**, change the second line, and select **Save changes**. Reload and confirm the revision appears.
4. Select **Delete**, then **Keep entry** to check cancellation. Select **Delete** again, confirm with **Delete entry**, and reload. History should be empty again.
5. Try saving whitespace alone and then more than 5,000 characters. Both attempts should show a validation error and leave the text in the editor. The test suite also simulates failed saves and unavailable history.

## Prototype sessions

- In the desktop session, two entries survived reload. Editing the older entry kept it in its original position in history.
- In the touch session, the **History** link reached the notes below the editor. Canceling deletion reopened the entry, and confirming deletion left history empty after reload. A 320-pixel layout check caught header overflow with fallback fonts, which the narrow layout now handles.
- In the recovery session, a simulated storage failure required a second save. The draft stayed in the editor and the retry saved it.

The next usability session should use a physical phone to check the editor and deletion dialog with the device’s on-screen keyboard.

## Browser storage

Entries are saved in local storage for the current browser profile and address. Anyone with access to that profile can read them. Clearing site data removes the journal, and drafts remain in memory while the editor is open. Use the same address, including the port, to revisit your entries.

The prototype has no account, backup, or device sync. Use synthetic entries for development and demos. Before inviting people to record sensitive notes, agree on the privacy, backup, and deployment requirements.
