import { useState } from 'react'
import { ROLE_CATALOG, ROLE_BY_TYPE, factionLabel } from './roles.js'
import { upsertGame, newId } from './storage.js'

const NAME_POOL = [
  'Alex', 'Sam', 'Robin', 'Jordan', 'Casey', 'Taylor', 'Morgan', 'Quinn',
  'Dakota', 'Riley', 'Charlie', 'Avery', 'Hayden', 'Skyler', 'Drew', 'Reese',
  'Phoenix', 'Sage', 'River', 'Rowan', 'Emery', 'Finley', 'Blake', 'Cameron',
  'Logan', 'Parker', 'Sasha', 'Kai', 'Nova', 'Ari', 'Indigo', 'Wren',
]

function pickNames(count, exclude = []) {
  const used = new Set(exclude.map((n) => n.toLowerCase()))
  const pool = NAME_POOL.filter((n) => !used.has(n.toLowerCase()))
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const out = []
  for (let i = 0; i < count; i++) {
    out.push(pool[i] ?? `Player ${exclude.length + i + 1}`)
  }
  return out
}

export default function GameSetup({ game, onBack, onUpdate }) {
  if (game.phase === 'setup-roles') {
    return <PickRoles game={game} onBack={onBack} onUpdate={onUpdate} />
  }
  return <AssignNames game={game} onBack={onBack} onUpdate={onUpdate} />
}

function PickRoles({ game, onBack, onUpdate }) {
  const [slots, setSlots] = useState(game.slots ?? [])

  const countByType = (type) => slots.filter((s) => s.type === type).length

  function add(type) {
    const def = ROLE_BY_TYPE[type]
    if (countByType(type) >= def.max) return
    setSlots([...slots, { id: newId(), type, nickname: '' }])
  }

  function removeSlot(id) {
    setSlots(slots.filter((s) => s.id !== id))
  }

  function next() {
    if (slots.length < 2) {
      alert('Add at least 2 roles.')
      return
    }
    const updated = { ...game, slots, phase: 'setup-assign' }
    upsertGame(updated)
    onUpdate(updated)
  }

  function autoname() {
    if (slots.length < 2) {
      alert('Add at least 2 roles first.')
      return
    }
    const existing = slots.filter((s) => s.nickname.trim()).map((s) => s.nickname.trim())
    const missing = slots.filter((s) => !s.nickname.trim())
    const names = pickNames(missing.length, existing)
    let i = 0
    const filled = slots.map((s) => (s.nickname.trim() ? s : { ...s, nickname: names[i++] }))
    const updated = {
      ...game,
      slots: filled,
      phase: 'night',
      currentNight: 1,
      living: filled.map((s) => s.id),
      history: [],
      shamanUsed: { kill: false, heal: false },
    }
    upsertGame(updated)
    onUpdate(updated)
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Header title={game.name} subtitle="Pick roles" onBack={onBack} />

      <h2 className="mb-3 text-sm uppercase tracking-wide text-neutral-400">Available roles</h2>
      <div className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ROLE_CATALOG.map((r) => {
          const used = countByType(r.type)
          const disabled = used >= r.max
          return (
            <button
              key={r.type}
              onClick={() => add(r.type)}
              disabled={disabled}
              className="rounded-lg bg-neutral-900 px-3 py-3 text-left ring-1 ring-neutral-800 transition hover:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:ring-neutral-800"
            >
              <div className="font-medium text-white">{r.label}</div>
              <div className="text-xs text-neutral-500">
                {factionLabel(r.faction)}
                {r.max === Infinity ? ` · ${used} added` : ` · ${used}/${r.max}`}
              </div>
            </button>
          )
        })}
      </div>

      <h2 className="mb-3 text-sm uppercase tracking-wide text-neutral-400">
        In this game ({slots.length})
      </h2>
      {slots.length === 0 ? (
        <p className="mb-8 text-neutral-500">Nothing added yet.</p>
      ) : (
        <ul className="mb-8 space-y-2">
          {slots.map((s, i) => (
            <li
              key={s.id}
              className="flex items-center justify-between rounded-lg bg-neutral-900 px-4 py-2.5 ring-1 ring-neutral-800"
            >
              <span className="text-white">
                <span className="mr-2 text-neutral-500">{i + 1}.</span>
                {ROLE_BY_TYPE[s.type].label}
              </span>
              <button
                onClick={() => removeSlot(s.id)}
                className="text-xs text-neutral-500 hover:text-red-400"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <button
          onClick={next}
          disabled={slots.length < 2}
          className="flex-1 rounded-lg bg-indigo-500 px-5 py-3 font-medium text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continue to wake-up
        </button>
        <button
          onClick={autoname}
          disabled={slots.length < 2}
          title="Auto-fill random nicknames and jump to night 1"
          className="rounded-lg bg-neutral-800 px-4 py-3 font-medium text-neutral-200 ring-1 ring-neutral-700 transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Autoname
        </button>
      </div>
    </main>
  )
}

function AssignNames({ game, onBack, onUpdate }) {
  const [slots, setSlots] = useState(game.slots)
  const [idx, setIdx] = useState(slots.findIndex((s) => !s.nickname.trim()) === -1 ? 0 : slots.findIndex((s) => !s.nickname.trim()))
  const [input, setInput] = useState(slots[idx]?.nickname ?? '')

  const current = slots[idx]

  function commit(e) {
    e?.preventDefault()
    const trimmed = input.trim()
    if (!trimmed) return
    const next = slots.map((s, i) => (i === idx ? { ...s, nickname: trimmed } : s))
    setSlots(next)
    const nextIdx = idx + 1
    if (nextIdx < next.length) {
      setIdx(nextIdx)
      setInput(next[nextIdx].nickname ?? '')
    } else {
      const ready = next.every((s) => s.nickname.trim())
      if (!ready) {
        const missing = next.findIndex((s) => !s.nickname.trim())
        setIdx(missing)
        setInput(next[missing].nickname ?? '')
        return
      }
      // All assigned — start night 1.
      const updated = {
        ...game,
        slots: next,
        phase: 'night',
        currentNight: 1,
        living: next.map((s) => s.id),
        history: [],
        shamanUsed: { kill: false, heal: false },
      }
      upsertGame(updated)
      onUpdate(updated)
    }
  }

  function backStep() {
    if (idx === 0) return
    const prev = idx - 1
    setIdx(prev)
    setInput(slots[prev].nickname ?? '')
  }

  function goBackToRoles() {
    const updated = { ...game, slots, phase: 'setup-roles' }
    upsertGame(updated)
    onUpdate(updated)
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Header title={game.name} subtitle="The city goes to sleep…" onBack={onBack} />

      <div className="mb-6 text-sm text-neutral-400">
        Waking up {idx + 1} of {slots.length}
      </div>

      <div className="mb-6 rounded-2xl bg-neutral-900 p-6 ring-1 ring-neutral-800">
        <div className="text-xs uppercase tracking-wide text-neutral-500">Role</div>
        <div className="mt-1 text-2xl font-semibold text-white">
          {ROLE_BY_TYPE[current.type].label}
        </div>
        <div className="mt-1 text-xs text-neutral-500">
          {factionLabel(ROLE_BY_TYPE[current.type].faction)}
        </div>
      </div>

      <form onSubmit={commit} className="mb-4 flex gap-2">
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Player nickname"
          className="flex-1 rounded-lg bg-neutral-800 px-4 py-3 text-white outline-none ring-1 ring-neutral-700 placeholder:text-neutral-500 focus:ring-indigo-500"
        />
        <button
          type="submit"
          className="rounded-lg bg-indigo-500 px-5 py-3 font-medium text-white transition hover:bg-indigo-400"
        >
          {idx + 1 === slots.length ? 'Start night 1' : 'Next'}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <button onClick={backStep} disabled={idx === 0} className="hover:text-white disabled:opacity-40">
          ← Previous
        </button>
        <button onClick={goBackToRoles} className="hover:text-white">
          Edit roles
        </button>
      </div>

      {slots.some((s) => s.nickname) && (
        <div className="mt-8">
          <h3 className="mb-2 text-xs uppercase tracking-wide text-neutral-500">Already assigned</h3>
          <ul className="space-y-1 text-sm text-neutral-400">
            {slots
              .map((s, i) => ({ s, i }))
              .filter(({ s }) => s.nickname.trim())
              .map(({ s, i }) => (
                <li key={s.id}>
                  <span className="text-white">{s.nickname}</span>
                  <span className="ml-2 text-neutral-500">{ROLE_BY_TYPE[s.type].label}</span>
                  {i === idx && <span className="ml-2 text-indigo-400">(editing)</span>}
                </li>
              ))}
          </ul>
        </div>
      )}
    </main>
  )
}

function Header({ title, subtitle, onBack }) {
  return (
    <div className="mb-8">
      <button onClick={onBack} className="mb-3 text-xs text-neutral-500 hover:text-white">
        ← Games
      </button>
      <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
      <div className="text-sm text-neutral-400">{subtitle}</div>
    </div>
  )
}
