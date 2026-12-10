# Tree Hole

Tree Hole is a private, mobile-first place to reflect on something you wrote on Threads. **Check in** opens a temporary chat with synthetic demo replies. **Journal** opens your browser-local entries and backups.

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

The suite covers the reflection flow, exact-text sharing, AI consent with synthetic fixtures, journal storage, backup round trips, and Threads mention review. `npm test` also runs the optional pilot server’s tests.

## Smoke check

1. Open Tree Hole in a fresh browser profile. Type a synthetic check-in, choose a support mode, and start the chat. Replies carry the synthetic demo label.
2. Open **Share preview**, choose an excerpt, edit it, continue to review, and cancel. Repeat with a short reflection and copy it. **Open in Threads** opens the new-post composer for manual paste.
3. Save an explicit takeaway to **Journal**. End and clear the chat, then reload. Check that the saved takeaway is still in Journal and the chat has cleared.
4. Edit the journal entry, export a backup, and restore it in a fresh browser profile. Re-import it and verify the skip count. Deleting an entry still asks for confirmation.

## Browser storage

Entries are saved in local storage for the current browser profile and address. Anyone with access to that profile can read them. Clearing site data removes the journal, and drafts remain in memory while the editor is open. Use the same address, including the port, to revisit your entries.

Use synthetic entries for development and demos. Chat contents stay temporary and separate from the journal. The static build stays in demo mode. See the [pilot checklist](PILOT.md), [invited AI setup](AI_PILOT.md), and [Threads integration decision](THREADS.md).

## Backup and restore

Use **Export backup** in **Journal backup** to download a version 1 JSON file. It contains readable journal text, entry IDs, and creation and edit timestamps. Keep it somewhere private.

Use **Restore backup** to select the file and review the confirmation. Restore merges new entries by ID, skips identical entries, and keeps the current entry when the imported one differs. The app reports all three counts. A file needs valid entries with unique IDs. Canceling, importing an invalid or unsupported file, or a failed browser write leaves the journal intact.
