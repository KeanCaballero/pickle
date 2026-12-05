# M7 — Turn alerts (design)

Decided with Kean on 2026-12-05 in two question rounds after M6 shipped.

## Alerts

| Alert | Who gets it | Text |
|---|---|---|
| Head to Court N | Each player newly put on a court that hasn't started | "Court 2: you and Mariel vs Mark and Jay" |
| You're up next | Players in the next court's worth of the line (4 doubles, 2 singles) | "{group}: you're up next on the board." Once, then not again until after they've played. |
| Session started | Group members not on the board, except whoever opened it | "{name} opened a board for {group}." Once per session. |
| You're the organizer now | Only the new organizer | "{group}: you run the board now." |

The player whose own tap caused a change gets no alert for it. Tapping an alert
opens the board for that group. No quiet hours. Ended sessions send nothing.

Not in M7: scheduled-game reminders (revisit with tournaments), results,
rating changes, removal from the line.

## Turning them on

- Off by default. Profile → Alerts: one main switch, then a checkbox per alert
  type (all ticked). "Send me a test alert". Link to the guide.
- The Home session card shows "Get alerts when it's your turn" until alerts are on.
- iPhone in Safari (not added to the Home Screen): the switch is replaced by the
  Add to Home Screen steps.
- Every device where a player turned alerts on gets them. Switch player (sign
  out) turns that device's alerts off.
- PICKLE open on screen: an in-app banner instead of a phone notification.
- A guide page, **/alerts**, explains setup on iPhone and Android, the four
  alerts and what to check when they don't arrive. Linked from the profile,
  the Home card and the landing page.

## Builder's calls (mine)

- The server decides and sends. A trigger on `roulette_sessions` stores each
  board change (old and new state) as an event and pings the `push-dispatch`
  Edge Function through pg_net. The function claims pending events, works out
  the alerts with a pure function (`_shared/alerts.ts`, unit tested) and sends.
  Events are only stored when someone has alerts on; events older than 10
  minutes are dropped instead of sent late.
- `push-dispatch` needs no login for the ping: it only drains events already in
  the database. Its test path ("Send me a test alert") requires the caller's
  session and only reaches the caller's own devices.
- Web Push is implemented directly with WebCrypto (VAPID ES256 + RFC 8291
  aes128gcm, `_shared/webpush.ts`), no library. Subject: the site URL.
- The VAPID public key is in the app (it is public). The private key is an
  Edge Function secret, `VAPID_PRIVATE_JWK`, which Kean pastes himself.
- Devices whose subscription the push service reports gone (404/410) are deleted.
- Safari requires a visible notification for every push, so on Safari the
  phone notification shows even when the app is open (no banner then).
- Demo mode has no server, so alerts are unavailable there (the profile says so).
