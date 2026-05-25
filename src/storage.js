const KEY = 'mafia:games'

export function loadGames() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function saveGames(games) {
  localStorage.setItem(KEY, JSON.stringify(games))
}

export function upsertGame(game) {
  const games = loadGames()
  const idx = games.findIndex((g) => g.id === game.id)
  if (idx === -1) games.unshift(game)
  else games[idx] = game
  saveGames(games)
}

export function deleteGame(id) {
  saveGames(loadGames().filter((g) => g.id !== id))
}

export function newId() {
  return Math.random().toString(36).slice(2, 10)
}
