/** The audit's fixed data: six players, one group, 14 doubles games (7 pairings × 2 rounds). */
export const PLAYERS: [name: string, avatar: string][] = [
  ['Kean', '🥒'], ['Mariel', '🦊'], ['Mark', '🐻'], ['Jay', '🐯'], ['Sam', '🦉'], ['Ana', '🐼'],
]
export const GROUP = 'Sunday Crew'
export const PAIRINGS: [string[], string[]][] = [
  [['Kean', 'Mariel'], ['Mark', 'Jay']],
  [['Kean', 'Sam'], ['Ana', 'Jay']],
  [['Mariel', 'Mark'], ['Sam', 'Ana']],
  [['Kean', 'Jay'], ['Mariel', 'Ana']],
  [['Mark', 'Sam'], ['Kean', 'Ana']],
  [['Kean', 'Mariel'], ['Sam', 'Jay']],
  [['Kean', 'Mark'], ['Mariel', 'Sam']],
]
export const SCORES: [number, number][] = [[11, 7], [9, 11], [11, 4], [12, 10], [6, 11], [11, 8], [11, 9]]
