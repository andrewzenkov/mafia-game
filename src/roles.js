export const ROLE_CATALOG = [
  { type: 'boss',    label: 'Boss of Mafia', faction: 'mafia',   max: 1,        canKill: true,  canHeal: false, canCheck: false },
  { type: 'putana',  label: 'Putana',        faction: 'mafia',   max: 1,        canKill: true,  canHeal: false, canCheck: false },
  { type: 'mafia',   label: 'Just Mafia',    faction: 'mafia',   max: Infinity, canKill: true,  canHeal: false, canCheck: false },
  { type: 'doctor',  label: 'Doctor',        faction: 'town',    max: 1,        canKill: false, canHeal: true,  canCheck: false },
  { type: 'police',  label: 'Police',        faction: 'town',    max: 1,        canKill: false, canHeal: false, canCheck: true  },
  { type: 'medium',  label: 'Medium',        faction: 'town',    max: 1,        canKill: false, canHeal: false, canCheck: false },
  { type: 'shaman',  label: 'Shaman',        faction: 'neutral', max: 1,        canKill: true,  canHeal: true,  canCheck: false },
  { type: 'killer',  label: 'Killer',        faction: 'neutral', max: 1,        canKill: true,  canHeal: false, canCheck: false },
]

export const ROLE_BY_TYPE = Object.fromEntries(ROLE_CATALOG.map((r) => [r.type, r]))

export function factionLabel(faction) {
  if (faction === 'mafia') return 'Mafia'
  if (faction === 'town') return 'Town'
  return 'Neutral'
}

// Mafia kill is performed by Boss; if dead, Putana; if dead, any living Just Mafia.
export function mafiaActor(slots, living) {
  const livingSet = new Set(living)
  const findAlive = (type) => slots.find((s) => s.type === type && livingSet.has(s.id))
  return findAlive('boss') || findAlive('putana') || findAlive('mafia') || null
}
