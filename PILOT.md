# Tree Hole seven-day pilot

Alex and two or three trusted testers will use the same HTTPS URL for seven days. Keep entries non-sensitive. Use a synthetic note such as “I took a walk at noon” and save exported backups privately. Feedback should cover the experience and should contain no journal text, backup files, or screenshots that show entries.

## Before day 1

- Publish the checked `dist/` output to an authorized static HTTPS host at a stable URL. For a host that serves the app under a directory, run `npm run build -- --base ./` after `npm ci`. Each browser profile stores its own journal for the URL’s origin. Keep the URL stable during the pilot.
- On the published URL, use synthetic entries to save, reload, find, edit, and export a note. Cancel deletion once, then confirm it and reload. Restore the downloaded file in a fresh browser profile and check that the note reappears after reload. Re-import it and confirm it is skipped.
- Complete the physical-phone checks below before sharing the URL.

## Physical phones

Repeat on **iOS Safari** and **Android Chrome**. Both checks are pending. Record the device, OS and browser version, and the steps for any blocker. Use synthetic entries only.

1. Open the pilot URL in portrait, tap the editor, and type enough text to scroll with the keyboard open. Check that you can reach **Save entry** by scrolling or dismissing the keyboard and save without losing the draft.
2. Reload, use **History** to reopen the note, and edit it. Check that the on-screen keyboard allows you to reach **Save changes** and that the edit survives reload.
3. Open **Delete** after editing. Check that both choices fit or can be reached by scrolling. Use **Keep entry** first and confirm that the note remains. Then confirm deletion and verify it after reload.
4. Export a backup with a synthetic note and restore it using the device’s Files picker. Check that the confirmation and result are usable at phone width.

## Days 1–7

| Day | Tester task |
| --- | --- |
| 1 | Open the link and try writing and saving a note without help. Reload and see if you can find it again. |
| 2–3 | Return when you have a reason to write. Note whether you returned and whether reopening or editing was easy. |
| 4–5 | Try finding an older note after saving a few entries. Try **Export backup**, delete a synthetic note after confirming, and try **Restore backup** without help. |
| 6 | If you return, note what prompted the visit or got in the way. Record any occasion when you wanted to access the journal on another device. |
| 7 | Share the feedback below with Alex. Alex summarizes what happened across testers. |

Send Alex a tester label, browser and device, and the following observations. Select **without help**, **with help**, or **couldn’t finish** for each task you attempted.

- Write and save an entry
- Find an older entry after returning
- Export and restore a backup
- Returned after the first session, with the number of return visits if known
- Where you got stuck and what you expected to happen
- When you wanted access from another device and what you were trying to do

## Day 7 decision

Review the collected feedback before marking the pilot complete. Repeated requests to access the same journal from different devices justify investigating sync. Repeated difficulty finding older entries is evidence to prioritize search. If both recur, compare which blocked more testers or prevented repeat use. If neither recurs, keep the scope browser-local and address the observed friction first. Defer accounts and analytics until the pilot provides a concrete reason to consider them.
