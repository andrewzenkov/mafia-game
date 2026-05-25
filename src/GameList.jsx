import { useState } from 'react'
import { loadGames, saveGames, deleteGame, newId } from './storage.js'

export default function GameList({ onOpen }) {
  const [games, setGames] = useState(loadGames())
  const [name, setName] = useState('')

  function refresh() {
    setGames(loadGames())
  }

  function create(e) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const game = {
      id: newId(),
      name: trimmed,
      createdAt: Date.now(),
      phase: 'setup-roles',
      slots: [],
      living: [],
      currentNight: 1,
      history: [],
      shamanUsed: { kill: false, heal: false },
    }
    const next = [game, ...games]
    saveGames(next)
    setGames(next)
    setName('')
    onOpen(game.id)
  }

  function remove(id) {
    if (!confirm('Delete this game?')) return
    deleteGame(id)
    refresh()
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="mb-8 text-3xl font-bold tracking-tight text-white">Mafia</h1>

      <form onSubmit={create} className="mb-8 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New game name"
          className="flex-1 rounded-lg bg-neutral-800 px-4 py-2.5 text-white outline-none ring-1 ring-neutral-700 placeholder:text-neutral-500 focus:ring-indigo-500"
        />
        <button
          type="submit"
          className="rounded-lg bg-indigo-500 px-5 py-2.5 font-medium text-white transition hover:bg-indigo-400"
        >
          Create
        </button>
      </form>

      <h2 className="mb-3 text-sm uppercase tracking-wide text-neutral-400">Games</h2>
      {games.length === 0 ? (
        <p className="text-neutral-500">No games yet.</p>
      ) : (
        <ul className="space-y-2">
          {games.map((g) => (
            <li
              key={g.id}
              className="flex items-center justify-between rounded-lg bg-neutral-900 px-4 py-3 ring-1 ring-neutral-800"
            >
              <button onClick={() => onOpen(g.id)} className="flex-1 text-left">
                <div className="font-medium text-white">{g.name}</div>
                <div className="text-xs text-neutral-500">
                  {labelForPhase(g)} · {new Date(g.createdAt).toLocaleDateString()}
                </div>
              </button>
              <button
                onClick={() => remove(g.id)}
                className="ml-3 rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-800 hover:text-red-400"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function labelForPhase(g) {
  if (g.phase === 'setup-roles') return 'Setup · pick roles'
  if (g.phase === 'setup-assign') return 'Setup · assign names'
  if (g.phase === 'night') return `Night ${g.currentNight}`
  if (g.phase === 'day') return `Day after night ${g.currentNight}`
  if (g.phase === 'ended') return 'Ended'
  return g.phase
}
