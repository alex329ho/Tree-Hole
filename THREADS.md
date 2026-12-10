# Threads integration decision

Tree Hole uses manual entry and an optional Threads link that stays in the tab. Sharing starts with an editable preview. **Copy reflection** copies the exact reviewed text. **Open in Threads** opens the new-post web intent at `https://www.threads.com/intent/post` with an empty query and no referrer. The user can paste, edit, publish, or exit in Threads. The reference stays separate from the composer destination. [Meta web intents](https://developers.facebook.com/documentation/threads/threads-web-intents) · [Dated implementation reference](https://github.com/opencoredev/social-sdk/blob/1faa10e6104934b5e613adcb80236d25bf67446d/apps/docs/docs/platforms/threads.mdx#web-intents)

## Permissions and publish webhooks

The December 10, 2026 pilot review confirmed that Meta restricts `threads_basic` to business use. Meta’s sample and Postman collection show that the permission authorizes access to the consenting person’s Threads profile and own media. Programmatic publishing uses the separate `threads_content_publish` scope. Meta’s approval for the proposed AI handling remains a separate decision. [Meta sample and collection](https://github.com/fbsamples/threads_api/tree/358a5ab66e3ab8aa642f2d9ed0047a2b666625fd) · [Meta permissions reference](https://developers.facebook.com/docs/permissions/reference/threads_basic/)

The `publish` webhook covers posts and replies and requires `threads_basic`. The November 2026 reference records the Threads webhooks sub-use case, applicable Live mode and access requirements, and private-media restrictions. A receiver would need a public HTTPS callback that answers Meta’s verification challenge and verifies `X-Hub-Signature-256`, plus the `publish` subscription and the user’s grant. [Meta Threads webhooks](https://developers.facebook.com/documentation/threads/webhooks) · [November 2026 reference](https://github.com/opencoredev/social-sdk/blob/1faa10e6104934b5e613adcb80236d25bf67446d/planning/feature-coverage/threads.json#L1766)

During the pilot review, the blank intent reached Threads’ sign-in screen. Automated sharing tests intercepted the intent URL and checked copy, cancel, and navigation. The signed-in composer and clipboard handoff remain pending on physical iOS Safari and Android Chrome. [Physical-phone checklist](PILOT.md#physical-phones)

Tester sign-in through Threads, broader post collection, automatic tracking, and notifications remain deferred. AI processing of mentions and automatic posting stay disabled while Meta approvals and data-handling terms are unconfirmed.

## Dedicated account mention pilot

An invited Threads tester tags the dedicated Tree Hole handle in a public post or in a public reply they wrote. Testers need a Threads account and never need to sign in to Tree Hole for the tag. An allowlisted operator signs in to Tree Hole with Google, opens **Review Threads mentions**, selects a reply language, and reviews the exact permalink, media ID, and public text before choosing **Send public reply** or **Skip mention**. The permalink opens in Threads so the operator can check the exact target. All three templates use the same generic Tree Hole homepage URL.

The Node server verifies Meta’s challenge and the HMAC SHA-256 of the exact request bytes using `X-Hub-Signature-256`. Intake accepts the `interaction` event’s `mentions` field for the configured app and account. It uses the mention’s media ID to find the exact object in `/{threads-user-id}/mentions` and requests only the ID, username, and permalink. If the object is not listed yet, the server returns `503` so Meta can retry. Only approved tester handles enter the queue. The account’s own handle is excluded. The reply is directed to the exact tagged media through `reply_to_id`, including a reply authored under another account’s post. The server does not substitute its parent or root if the exact target is unavailable.

SQLite keeps the media ID, public permalink, arrival time, review state, and any Meta container or published reply ID. It excludes webhook post text, credentials, and journal entries. The media ID is unique across delivery retries and server restarts. The server claims the row before the first outbound write. If a request fails or the process stops during sending, the row stays locked for manual verification. Check Threads before considering any follow-up. The operator screen provides no resubmit action for that row. The integration makes no AI calls.

### Operator setup

Use the approved HTTPS Node host and configure Google sign-in for the exact pilot origin. Keep the database on a private persistent volume with one database shared by the pilot server across restarts. A static Pages build cannot receive the webhook. [Google sign-in setup](AI_PILOT.md)

| Server setting | Value |
| --- | --- |
| `THREADS_MENTIONS_ENABLED` | `true` for the approved tester webhook and queue. Omit this for the default disabled state. |
| `THREADS_APP_ID` and `THREADS_APP_SECRET` | ID and secret from the one approved Meta app. |
| `THREADS_WEBHOOK_VERIFY_TOKEN` | A generated secret supplied when registering the callback. |
| `THREADS_ACCOUNT_ID`, `THREADS_ACCOUNT_HANDLE`, `THREADS_ACCESS_TOKEN` | The dedicated Threads account’s ID, handle without `@`, and server-side user token. Confirm the token subject and grants in Meta’s tools before enabling intake. |
| `THREADS_TESTER_HANDLES` | Comma-separated, approved Threads handles without `@`. Confirm ownership at enrollment and update the list for handle changes or tester withdrawal. |
| `THREADS_OPERATOR_SUBS` | Comma-separated Google `sub` values. Obtain these verified account IDs through the approved operator onboarding process. |
| `THREADS_DB_PATH` | Absolute path to the SQLite file on the persistent volume. Preserve it through restarts and rollbacks so old deliveries cannot reopen reviewed mentions. |
| `THREADS_SEND_ENABLED` | Leave unset for the preview and skip pilot. Set `true` only for an authorized live publish test or approved operator-reviewed pilot. There is no automatic posting setting. |

Keep Meta secrets and tokens in the host’s secret store. Configure host and proxy logging to exclude request bodies, authentication headers, and webhook query strings, which can contain the verification token. Register `https://<pilot-host>/api/threads/webhook` under the Threads webhook use case and subscribe to `mentions` for the dedicated account per the App Dashboard. Enable replies only after checking the callback and signed deliveries with sending disabled. At pilot close, disable sending and unsubscribe before retiring the database under the agreed retention policy. [Meta Threads webhooks](https://developers.facebook.com/documentation/threads/webhooks) · [Dated reference for the `mentions` delivery format](https://github.com/opencoredev/social-sdk/blob/003b57a63e4c81acdb11e77c0c2a398da1aaccc6/packages/social-sdk/tests/threads-native-reads.test.ts#L535)

### Permissions, tester access, and App Review

1. In Meta’s App Dashboard, confirm the Threads use case, webhook sub-use case, and permitted access for the exact pilot. Request `threads_basic` and `threads_manage_mentions` for the dedicated account. Meta restricts `threads_basic` to business use. Confirm that the named account, pilot and public template replies qualify before onboarding. Use the App Dashboard’s tester roles and have each tester accept the invitation where Meta requires it. Tree Hole’s own handle allowlist applies separately. [Meta permissions reference](https://developers.facebook.com/docs/permissions/reference/threads_basic/) · [Meta mentions documentation](https://developers.facebook.com/documentation/threads/threads-mentions)
2. For operator-reviewed replies, confirm and request `threads_content_publish` and `threads_manage_replies` alongside `threads_manage_mentions`. Check the dedicated token actually has all approved scopes and belongs to the configured account. A tester preview depends on the access granted in the App Dashboard. A wider rollout would need the applicable App Review, access level and Live mode approval. [Meta reply documentation](https://developers.facebook.com/documentation/threads/retrieve-and-manage-replies/create-replies) · [Meta sample and request collection](https://github.com/fbsamples/threads_api/tree/358a5ab66e3ab8aa642f2d9ed0047a2b666625fd)
3. For review, describe the dedicated account, intentional public tag, metadata retained, tester and operator gates, one-at-a-time review, generic link, and how to revoke tokens and remove pilot data. Provide the policy URL, test instructions and a recording showing delivery, exact target and reply text, Skip, and an explicitly approved Send if requested. Confirm permitted use and access in writing before widening the pilot. Broader ingestion, automatic posting and any AI processing would require their own approval and data-handling review.

### Live Threads tester checklist

1. With send disabled, have an approved tester author a public synthetic post containing the dedicated handle. Have them also author a public synthetic reply tagging the handle beneath another consenting account’s post. They can do both while signed out of Tree Hole. Verify that Meta delivers both signed events and that the queue links to the exact two authored objects. For the nested reply, verify that the link and media ID belong to the tagged reply. If either exact object is missing from the mentions endpoint, record that case and keep send disabled.
2. Have an operator review the English, Traditional Chinese and Cantonese templates. Confirm that all previews show the same generic homepage URL. Skip a third synthetic mention. Verify that retries leave a single row and that a signed-in non-operator cannot review it.
3. After explicit approval, enable sending for the live smoke test. Send one reviewed synthetic reply to each of the first two targets. In Threads, verify the author, exact template and that the replies appear directly beneath their respective tagged objects. Run a deletion check on another synthetic mention and verify that send reports it unavailable without replying to the parent. Turn sending off again if authorization covers only the smoke test.
4. Record pass or fail separately for actual Threads testers, including role and permission issues. Record device or browser if relevant. Avoid collecting tester post text or account credentials in the results.

## Phone share action protocol

Run on actual **iOS Safari** and **Android Chrome** with the Threads app available, using a shareable synthetic post that the tester owns. Record the OS, browser and app versions, whether the system offered usable text or just a link, the number of steps, and any point where the tester got stuck. Keep the content out of the results.

1. Open the synthetic post and tap the Threads share control. Inspect the system actions. In the current release, copy the user-written text if available and paste it into **Your words** in Tree Hole. Time the switch back to the browser and check that pasted text remains editable.
2. Repeat with **Copy link** or a share that provides only a URL. Paste it into **Add a Threads link**. Verify that the link stays a reference and **Start private chat** still asks for the tester’s own words.
3. If this friction warrants a future, separately approved receiver prototype, install it on each phone and check whether the OS offers it as a share target. Select it explicitly with text plus a URL, then with a URL alone. In both cases it should stage the data for review and allow cancellation. A link-only handoff should still ask for the user’s words. Record whether the target appears and what fields are delivered on each OS before deciding what to support.
