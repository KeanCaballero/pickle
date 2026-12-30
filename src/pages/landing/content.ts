/**
 * Landing copy that is lists. Every claim is checked against the code:
 * rating.ts (PickleRank), roulette.ts, scoring.ts, sync/engine.ts, sync/liveMatch.ts,
 * JoinPage.tsx and ProfilesPage.tsx. Don't add a claim the app can't back up.
 */
export const HERO_LINE =
  'Score your games, track every rating, and settle every rivalry with your pickleball crew. All from your phone, right at the court.'

export const CAPABILITIES = [
  'Side-out 0-0-2 scoring',
  'Pickle Roulette courts',
  'Double elimination brackets',
  'Courtside voice announcer',
  '27 studio profile VFX',
  'Offline-first PWA',
  'PNG share cards',
  'Post-game kudos',
  'Group hall of fame',
] as const

export const STEPS = [
  { title: 'Select your friends.', body: 'Tick who showed up today. Anyone who arrives late joins the queue for the next court.' },
  { title: 'Build your teams.', body: 'Pick partners yourself, or let Roulette split everyone by rating and skip repeat partners.' },
  { title: 'Play the match.', body: 'Tap the team that won each rally. PICKLE keeps the score, the server and the call.' },
  { title: 'Watch your ranking change.', body: 'The moment the match ends, everyone’s PickleRank updates. Beat a stronger team and you gain more.' },
] as const

export const FAQ = [
  {
    q: 'What is PICKLE?',
    a: 'A pickleball companion for your group of friends. It picks teams, keeps the live score, saves every result, and turns them into ratings, rivalries and stats.',
  },
  {
    q: 'How do I join my group?',
    a: 'Open the invite link or scan the QR code someone in your group shares. Then sign in with your name and PIN, or create a profile.',
  },
  {
    q: 'How does PickleRank work?',
    a: 'It is a rating built from completed matches. Everyone starts at 1000. Winners gain what losers drop, and beating a stronger team gains more. Singles and doubles share one rating.',
  },
  {
    q: 'What scoring rules does PICKLE use?',
    a: 'Side out scoring to 11, win by 2. Doubles start at 0-0-2, and PICKLE tracks the server rotation and reads out the call. Singles work too.',
  },
  {
    q: 'Can I follow a match without playing?',
    a: 'Yes. Open any live match and the score updates as points are played. One player keeps score, and another player can take over if needed.',
  },
  {
    q: 'What if there is no signal at the courts?',
    a: 'Keep scoring. Points are saved on your phone first and upload when you are back online, in the order they were played.',
  },
] as const
