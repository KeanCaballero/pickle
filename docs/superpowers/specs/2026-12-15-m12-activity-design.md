# M12 — Activity feed and inbox (design)

## Why

Today, news in a group is scattered:
- results are in each group's Matches;
- a new game shows only on the group's Games tab;
- badges sit on profiles;
- a tournament winner is on the tournament page.

Kean's group lives in a group chat. A single "what happened" place in PICKLE lets people catch up without scrolling the chat. "For you" is the part that matters most: things that involve you. Kean asked to plan and proceed without a question round, so the calls below are Claude's; they're listed at the end to check.

## Goals

1. An **Activity** page (`/activity`) with two views, **All** and **For you**, listing the last 30 days in your groups, newest first, grouped by day ("Today", "Yesterday", "Mon 14 Dec"):
   - **Result:** "Kean & Mariel beat Mark & Jay 11–5". It links to the match.
   - **New game:** "Kean posted a game · Sun 7:00 pm, Rizal courts". It links to the game.
   - **Game cancelled:** "Sunday's game was cancelled". It links to the game.
   - **Joined:** "Lea joined Sunday Crew".
   - **Tournament winner:** "Kean & Mariel won Saturday Cup". It links to the tournament.
   - **Your badge:** "You earned Nail-biter". It links to Me.
2. **For you** keeps:
   - results you played in;
   - games in your groups you haven't answered;
   - cancellations of games you said Going or Maybe to;
   - your badges.
3. **Unread:**
   - a bell in Home's header links to Activity and shows a dot when something in For you is newer than your last visit;
   - opening Activity marks everything read;
   - "last seen" is kept per player on the phone.

## Non-goals

- No server table and no push alerts for feed items. Games and tournaments already alert (M7, M8, M10).
- No likes, comments or reactions.
- Other players' badges aren't shown: their full history isn't on your phone, and a partial count would be wrong.

## Anti-goals

- **An item about something that didn't happen.** Every item comes from a saved row: a finished match, a game, a membership or a finished tournament.
- **Duplicate items** after a sync. Items are keyed by their source id.

## Approaches

| Approach | Trade-off |
|---|---|
| **A · Built on the phone from data it already syncs** ✅ | No migration, and it works offline for what's synced. "Last seen" is per phone. |
| B · Server `notifications` table filled by triggers | Read state follows you across phones, but it needs a migration, RLS, backfill and fan-out per member. More than the group needs now. |

## How it works

- `src/domain/activity.ts` (pure): `buildActivity(input, me, now): ActivityItem[]`, where:
  - `ActivityItem { id; kind; at; groupId; forYou: boolean; ... }`;
  - the input is the local matches with rosters, games with my answers, group members with `joined_at`, finished tournaments and my badges;
  - it keeps 30 days, sorted newest first, with ids `${kind}:${sourceId}`.
- `src/app/activity.ts`: `useActivity()` gathers the inputs, and `useUnread()` compares against `pickle.activity.seen.<playerId>`.
- `src/pages/ActivityPage.tsx`: a `Segmented` control for All / For you, day headings, and a `List` of rows.
- Home header: a bell button "Activity" with a dot labelled "new".

## Calls Claude made (check these)

1. Feed first (M12), seasons next (M13).
2. Window of 30 days. Read state lives on each phone.
3. Only your own badges appear.
4. No reactions or comments.
