# Threads integration decision

Tree Hole uses manual entry and an optional Threads link that stays in the tab. Sharing starts with an editable preview. **Copy reflection** copies the exact reviewed text. **Open in Threads** opens the new-post web intent at `https://www.threads.com/intent/post` with an empty query and no referrer. The user can paste, edit, publish, or exit in Threads. The reference stays separate from the composer destination. [Meta web intents](https://developers.facebook.com/documentation/threads/threads-web-intents) · [Dated implementation reference](https://github.com/opencoredev/social-sdk/blob/1faa10e6104934b5e613adcb80236d25bf67446d/apps/docs/docs/platforms/threads.mdx#web-intents)

## Permissions and publish webhooks

The December 10, 2026 pilot review confirmed that Meta restricts `threads_basic` to business use. Meta’s sample and Postman collection show that the permission authorizes access to the consenting person’s Threads profile and own media. Programmatic publishing uses the separate `threads_content_publish` scope. Meta’s approval for the proposed AI handling remains a separate decision. [Meta sample and collection](https://github.com/fbsamples/threads_api/tree/358a5ab66e3ab8aa642f2d9ed0047a2b666625fd) · [Meta permissions reference](https://developers.facebook.com/docs/permissions/reference/threads_basic/)

The `publish` webhook covers posts and replies and requires `threads_basic`. The November 2026 reference records the Threads webhooks sub-use case, applicable Live mode and access requirements, and private-media restrictions. A receiver would need a public HTTPS callback that answers Meta’s verification challenge and verifies `X-Hub-Signature-256`, plus the `publish` subscription and the user’s grant. [Meta Threads webhooks](https://developers.facebook.com/documentation/threads/webhooks) · [November 2026 reference](https://github.com/opencoredev/social-sdk/blob/1faa10e6104934b5e613adcb80236d25bf67446d/planning/feature-coverage/threads.json#L1766)

During the pilot review, the blank intent reached Threads’ sign-in screen. Automated sharing tests intercepted the intent URL and checked copy, cancel, and navigation. The signed-in composer and clipboard handoff remain pending on physical iOS Safari and Android Chrome. [Physical-phone checklist](PILOT.md#physical-phones)

Keep Threads OAuth, post ingestion, automatic tracking, and notifications deferred. Revisit them only if Meta explicitly permits the exact use case and the proposed AI data handling. Record the approved scope, permitted use, and provider handling rules before implementation.

## Phone share action protocol

Run on actual **iOS Safari** and **Android Chrome** with the Threads app available, using a shareable synthetic post that the tester owns. Record the OS, browser and app versions, whether the system offered usable text or just a link, the number of steps, and any point where the tester got stuck. Keep the content out of the results.

1. Open the synthetic post and tap the Threads share control. Inspect the system actions. In the current release, copy the user-written text if available and paste it into **Your words** in Tree Hole. Time the switch back to the browser and check that pasted text remains editable.
2. Repeat with **Copy link** or a share that provides only a URL. Paste it into **Add a Threads link**. Verify that the link stays a reference and **Start private chat** still asks for the tester’s own words.
3. If this friction warrants a future, separately approved receiver prototype, install it on each phone and check whether the OS offers it as a share target. Select it explicitly with text plus a URL, then with a URL alone. In both cases it should stage the data for review and allow cancellation. A link-only handoff should still ask for the user’s words. Record whether the target appears and what fields are delivered on each OS before deciding what to support.
