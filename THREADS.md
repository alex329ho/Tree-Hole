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

The approved pilot origin is `https://tree-hole-pilot.onrender.com`. Use the Node build from the verified head of PR #9, which includes PR #8 and PR #7. Record the full commit from the Render deploy event before relying on the service. Use that same origin for Google sign-in and the generic link in the public templates. [PR #9](https://github.com/alex329ho/Tree-Hole/pull/9) · [Google sign-in setup](AI_PILOT.md)

| Server setting | Value |
| --- | --- |
| `THREADS_MENTIONS_ENABLED` | `true` for the approved tester webhook and queue. Omit this for the default disabled state. |
| `THREADS_APP_ID` and `THREADS_APP_SECRET` | Threads App ID and Threads App Secret from the same approved Meta app. See the dashboard checks below. The live numeric ID is pending confirmation. |
| `THREADS_WEBHOOK_VERIFY_TOKEN` | A generated secret supplied when registering the callback. |
| `THREADS_ACCOUNT_ID`, `THREADS_ACCOUNT_HANDLE`, `THREADS_ACCESS_TOKEN` | The dedicated Threads account’s ID, handle without `@`, and server-side user token. Confirm the token subject and grants in Meta’s tools before enabling intake. |
| `THREADS_TESTER_HANDLES` | Comma-separated, approved Threads handles without `@`. Confirm ownership at enrollment and update the list for handle changes or tester withdrawal. |
| `THREADS_OPERATOR_SUBS` | Comma-separated verified Google `sub` values from the operator setup below. |
| `THREADS_DB_PATH` | `/var/data/threads.sqlite` on the Render persistent disk. Preserve the same disk and file through restarts and rollbacks. |
| `THREADS_SEND_ENABLED` | Leave unset or set `false` for intake and review. With Alex’s explicit approval, set `true` for the two exact smoke-test targets and return to `false` after the test. |

#### Render service and disk

On the approved Render **Web Service**, use the native Node runtime, one paid instance, `npm ci && npm run build` as the build command, and `npm run serve:pilot` as the start command. Set `HOST=0.0.0.0` and let Render supply `PORT`. In **Environment**, set `TREE_HOLE_PILOT_ORIGIN=https://tree-hole-pilot.onrender.com`, `GOOGLE_CLIENT_ID` for that origin, and the settings in the table. Store the Meta secret, webhook verification token, and account access token in Render’s environment secret settings. Keep request bodies, authorization headers, and webhook query strings out of access logs.

In the service’s **Disks** tab, choose **Add Disk** if this pilot service has no disk. Use name `tree-hole-threads`, mount path `/var/data`, and size `1 GB` for a new pilot disk. If the service already holds a pilot queue, keep its existing disk and record its mount and `THREADS_DB_PATH`. From the running service’s **Shell**, `df -P /var/data` should report the mounted disk and `test -f /var/data/threads.sqlite` should succeed after startup with intake enabled. If using an existing mount, check the corresponding paths. Restart the same service from **Manual Deploy → Restart service** and keep the disk attached. Google sessions are in memory, so sign back in after restart before checking the queue. [Render persistent disks](https://render.com/docs/disks) · [Render Web Services](https://render.com/docs/web-services)

#### Obtain the verified Google operator ID

1. Set up a Google OAuth **Web application** client with `https://tree-hole-pilot.onrender.com` under **Authorized JavaScript origins**. Add the operator to **Audience → Test users** if the client is External and in Testing. For first-time enrollment, deploy Google sign-in with mention intake disabled until you have the operator’s `sub`. [Google sign-in setup](AI_PILOT.md#google-sign-in-setup)
2. On the operator’s trusted browser, open DevTools **Network** and sign in to Tree Hole with the intended Google account. Find the same-origin `POST /api/auth/google` with a `204` response. This confirms Tree Hole verified the Google ID token against the pilot client ID and its one-time sign-in nonce. In that browser session, the request payload contains the Google ID token in `credential`. Keep it on the operator’s machine and clear the clipboard and Network log after enrollment.
3. From the Tree Hole checkout on that trusted machine, with dependencies installed and access to Google’s signing keys, run the verifier below soon after sign-in. Enter the same web client ID used on Render and paste the `credential` value at the hidden prompt. The Google library verifies the signature, audience, issuer, and expiration and prints only `sub`. Set `THREADS_OPERATOR_SUBS` in Render to that exact value. After enabling intake and deploying, sign in again and confirm **Review Threads mentions** appears for the operator. [Google ID-token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)

```bash
(
  read -r -p 'Pilot Google web client ID: ' tree_hole_client_id
  read -r -s -p 'Google credential from the successful sign-in: ' tree_hole_credential
  printf '\n' >&2
  GOOGLE_CLIENT_ID="$tree_hole_client_id" node --input-type=module -e '
    import { OAuth2Client } from "google-auth-library"
    import { readFileSync } from "node:fs"
    try {
      const audience = process.env.GOOGLE_CLIENT_ID?.trim()
      if (!audience) throw new Error("Missing client ID")
      const ticket = await new OAuth2Client(audience).verifyIdToken({
        idToken: readFileSync(0, "utf8").trim(), audience,
      })
      const sub = ticket.getPayload()?.sub
      if (typeof sub !== "string" || !sub) throw new Error("Missing subject")
      console.log(sub)
    } catch {
      console.error("Google credential verification failed. Check the pilot client ID and use a fresh sign-in.")
      process.exitCode = 1
    }
  ' <<< "$tree_hole_credential"
)
```

### Meta dashboard checks

1. **App and ID.** Open the approved app in Meta’s App Dashboard. Under **App settings → Basic**, copy the field labeled **Threads App ID** to `THREADS_APP_ID` and **Threads App Secret** to Render’s `THREADS_APP_SECRET`. In the use-case dashboard these Threads credentials can also appear under **Use cases → Threads → Customize → Settings**. Keep the Meta parent app ID, dedicated account’s app-scoped user ID, and both media IDs separate. The current receiver compares `THREADS_APP_ID` to the signed event’s `app_id` and `THREADS_ACCOUNT_ID` to its `target_id`. Confirm both matches on real `mentions` deliveries. If either differs, record which dashboard value and event field differ and keep sending disabled while investigating. [Meta app setup](https://developers.facebook.com/documentation/threads/get-started/create-an-app) · [Meta Postman collection](https://github.com/fbsamples/threads_api/tree/358a5ab66e3ab8aa642f2d9ed0047a2b666625fd) · [Reference `mentions` event](https://github.com/opencoredev/social-sdk/blob/003b57a63e4c81acdb11e77c0c2a398da1aaccc6/packages/social-sdk/tests/threads-native-reads.test.ts#L535)
2. **Tester roles.** In **App roles → Roles**, confirm the dedicated account and the author of both test mentions have an accepted role that permits Threads use for this app. For an invited Threads tester, check **Threads → Settings → Account → Website permissions → Invites** with that account and accept the invitation. Confirm the role status in the dashboard and add the author’s current handle, without `@`, to `THREADS_TESTER_HANDLES`. The other account supplies the public parent post and consents to its use in the test. [Meta app setup](https://developers.facebook.com/documentation/threads/get-started/create-an-app)
3. **Permissions and account token.** In the Threads use case’s **Customize → Permissions and features**, record the access level and review status for `threads_basic` and `threads_manage_mentions`. Confirm the app mode permits the tester deliveries for this use case and that the pilot is within Meta’s business-use terms. For sending, also confirm `threads_content_publish` and `threads_manage_replies`. In Meta’s token debugger, check validity, expiry, issuing app, and the actual granted scopes of the dedicated account token. Use `GET /me?fields=id,username` with that token to confirm it belongs to the configured account. Record missing scopes or an app-mode restriction only when the dashboard or API supplies evidence. [Meta permissions reference](https://developers.facebook.com/docs/permissions/reference/threads_basic/) · [Meta reply documentation](https://developers.facebook.com/documentation/threads/retrieve-and-manage-replies/create-replies) · [Meta token debugger](https://developers.facebook.com/tools/debug/accesstoken/)
4. **Webhooks.** In **Use cases**, confirm the Threads webhooks sub-use case is enabled. Under its **Customize → Webhooks** settings, register `https://tree-hole-pilot.onrender.com/api/threads/webhook` with the value from `THREADS_WEBHOOK_VERIFY_TOKEN`, choose **Verify and save**, and subscribe to `mentions`. Verify the callback challenge receives HTTP `200`, the `mentions` subscription is active, and the dedicated account is authorized for it. For real events, check that `X-Hub-Signature-256` verifies and that `topic`, `values.field`, and `values.value.id` identify the exact mention. A dashboard test delivery can check reachability and signing. Count the two real events authored by the accepted tester in the smoke test. [Meta Threads webhooks](https://developers.facebook.com/documentation/threads/webhooks)
5. **App Review.** Record approval for the dedicated account, intentionally tagged public posts, minimal retained metadata, tester and operator gates, reviewed replies, and the generic link. Supply the policy URL, test instructions and a recording of the exact target and preview, Skip, and an explicitly approved Send if requested. Confirm Meta’s access level, Live mode requirements, and permitted use before widening the pilot. At pilot close, disable sending and unsubscribe before retiring the database under the agreed retention policy.

### Live Threads tester checklist

1. **Prepare with sending disabled.** Record the deployed PR #9 commit, Threads App ID, callback status, app mode, accepted tester role, identity and scope checks, and disk mount. Verify the signed-in operator sees **Public sending is disabled** and the queue becomes unavailable on sign-out. In Threads, the accepted tester authors a public synthetic post tagging the dedicated handle (**A**) and a public synthetic reply tagging it under another consenting account’s public post (**B**). Capture their two public permalinks and the separate parent permalink for B. Use neutral text such as `Tree Hole smoke A @<handle>` or `Tree Hole smoke B @<handle>`.
2. **Verify the dedicated account can read both mentions.** With its token in an `Authorization: Bearer` header, use `GET https://graph.threads.com/me?fields=id,username`, then `GET https://graph.threads.com/{THREADS_ACCOUNT_ID}/mentions?fields=id,username,permalink&limit=50`. Follow `paging.cursors.after` if needed. Match both exact permalinks and the tester handle. Record the media ID returned for each. For B, the returned ID and link must identify the reply itself. If either is missing, record that target and the HTTP status or Meta error and keep sending disabled. [Meta mentions documentation](https://developers.facebook.com/documentation/threads/threads-mentions)
3. **Verify delivery and queue once per target.** For each real event, compare the webhook’s media ID with the corresponding Graph result. Record the HTTP outcome in Meta’s delivery tools where available. In **Review Threads mentions**, count one pending item per media ID. Open both queue links in Threads and verify the tagged objects match the saved permalinks, including the child reply for B. Confirm **Send public reply** is disabled on both items. Leave both pending. If Meta offers redelivery of the original signed event, check the item count again after redelivery and record that result separately.
4. **Verify persistence.** Restart the same Render service with sending still disabled. Wait for it to come back on the same deploy, sign back in, and compare both IDs, exact links, and pending states. Expect one row for A and one for B. If Meta offers a retry after restart, repeat the duplicate check. Record before and after counts.
5. **Send only after Alex’s explicit authorization for A and B.** Review the locale, exact text, and target for each. Enable `THREADS_SEND_ENABLED=true` for the time-limited test, sign back in after the deploy, and send the reviewed template once per exact media ID. In Threads, confirm the dedicated account authored the exact text directly beneath A, and directly beneath the tagged reply for B. Record the published reply IDs and placement separately. If a write fails or is uncertain, inspect the target in Threads before any further action. Set `THREADS_SEND_ENABLED=false` as soon as the authorized test ends, including if it ends early. After Render comes back, sign in and verify **Public sending is disabled** again.

Record these results privately. Use public permalinks and media IDs for the two synthetic targets. Keep tokens, signatures, Google subjects, full webhook bodies, and authorization headers out of the record.

| Target | Exact Graph mention | Signed live delivery | Queue link and count before restart | Count and state after restart | Authorized publish and placement |
| --- | --- | --- | --- | --- | --- |
| A · public tagged post | Pending | Pending | Pending | Pending | Awaiting authorization |
| B · tagged reply under the consenting account’s post | Pending | Pending | Pending | Pending | Awaiting authorization |

#### Isolate a blocker

| Evidence | What to check and record |
| --- | --- |
| Connection fails before HTTP reaches the service | Identify the hostname and proxy result. A Cloud `CONNECT 403` is an egress denial and supplies no Meta permission or callback result. |
| Meta rejects the challenge or reports callback delivery failed | Record the callback path, status, time, and whether Meta’s verification passed. An app `403` on GET points to the subscribe mode or verification token. An app `401` on POST means the signature was missing, invalid, or produced with a different secret. |
| Meta returns a Graph error | Record the endpoint, HTTP status, and Meta’s error code, subcode, and trace ID if present. Check the token subject, expiry, app mode, accepted tester role, and granted scope for that operation. |
| Graph returns one exact target or neither, with HTTP `200` | Record which ID or permalink is absent, especially if only the parent appears for B. Recheck public visibility, tagging, accepted tester status, and the dedicated account. |
| Graph returns both but the queue is missing a row | Check the signed delivery’s `app_id`, `target_id`, `topic`, field and media ID. HTTP `204` can acknowledge an ignored event or a duplicate. Check the tester handle and permalink against the queue’s accepted author and target. HTTP `503` can indicate the lookup did not find the mention yet or failed upstream. |
| The operator queue does not open or lacks a previously seen row after restart | Sign back in, verify the operator `sub` and deployed commit, then check the mounted disk and exact `THREADS_DB_PATH`. |

## Phone share action protocol

Run on actual **iOS Safari** and **Android Chrome** with the Threads app available, using a shareable synthetic post that the tester owns. Record the OS, browser and app versions, whether the system offered usable text or just a link, the number of steps, and any point where the tester got stuck. Keep the content out of the results.

1. Open the synthetic post and tap the Threads share control. Inspect the system actions. In the current release, copy the user-written text if available and paste it into **Your words** in Tree Hole. Time the switch back to the browser and check that pasted text remains editable.
2. Repeat with **Copy link** or a share that provides only a URL. Paste it into **Add a Threads link**. Verify that the link stays a reference and **Start private chat** still asks for the tester’s own words.
3. If this friction warrants a future, separately approved receiver prototype, install it on each phone and check whether the OS offers it as a share target. Select it explicitly with text plus a URL, then with a URL alone. In both cases it should stage the data for review and allow cancellation. A link-only handoff should still ask for the user’s words. Record whether the target appears and what fields are delivered on each OS before deciding what to support.
