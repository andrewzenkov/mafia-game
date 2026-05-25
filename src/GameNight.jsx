import { useMemo, useState } from 'react'
import { ROLE_BY_TYPE, factionLabel, mafiaActor } from './roles.js'
import { upsertGame } from './storage.js'

const NO_TARGET = '__none__'

function computeAttackers({ actor, a, killerSlot, shamanSlot }) {
  const map = {}
  const add = (id, label) => {
    if (!id || id === NO_TARGET) return
    if (!map[id]) map[id] = []
    map[id].push(label)
  }
  if (actor) {
    add(a.mafiaTarget, `Mafia (${actor.nickname} · ${ROLE_BY_TYPE[actor.type].label})`)
  }
  if (killerSlot && a.killerKind === 'kill') {
    add(a.killerTarget, `Killer (${killerSlot.nickname})`)
  }
  if (shamanSlot && a.shamanKind === 'kill') {
    add(a.shamanTarget, `Shaman (${shamanSlot.nickname})`)
  }
  return map
}

export default function GameNight({ game, onBack, onUpdate }) {
  if (game.phase === 'ended') {
    return <EndScreen game={game} onBack={onBack} />
  }
  if (game.phase === 'day') {
    return <DayVote key={`day-${game.currentNight}`} game={game} onBack={onBack} onUpdate={onUpdate} />
  }
  return <NightFlow key={`night-${game.currentNight}`} game={game} onBack={onBack} onUpdate={onUpdate} />
}

function NightFlow({ game, onBack, onUpdate }) {
  const livingSet = useMemo(() => new Set(game.living), [game.living])
  const livingSlots = game.slots.filter((s) => livingSet.has(s.id))

  const actor = mafiaActor(game.slots, game.living)
  const doctorSlot = livingSlots.find((s) => s.type === 'doctor')
  const policeSlot = livingSlots.find((s) => s.type === 'police')
  const mediumSlot = livingSlots.find((s) => s.type === 'medium')
  const shamanSlot = livingSlots.find((s) => s.type === 'shaman')
  const killerSlot = livingSlots.find((s) => s.type === 'killer')

  const steps = useMemo(() => {
    const out = []
    if (actor) out.push('mafia')
    if (doctorSlot) out.push('doctor')
    if (policeSlot) out.push('police')
    if (mediumSlot) out.push('medium')
    if (shamanSlot) out.push('shaman')
    if (killerSlot) out.push('killer')
    out.push('resolve')
    return out
  }, [actor, doctorSlot, policeSlot, mediumSlot, shamanSlot, killerSlot])

  const [stepIdx, setStepIdx] = useState(0)
  const [actions, setActions] = useState({
    mafiaTarget: '',
    doctorTarget: '',
    policeTarget: '',
    shamanKind: 'skip',
    shamanTarget: '',
    killerKind: 'skip',
    killerTarget: '',
  })

  const step = steps[stepIdx]
  const nameOf = (id) => game.slots.find((x) => x.id === id)?.nickname ?? '—'
  const roleLabel = (id) => {
    const s = game.slots.find((x) => x.id === id)
    return s ? ROLE_BY_TYPE[s.type].label : ''
  }

  function setField(k, v) {
    setActions((a) => ({ ...a, [k]: v }))
  }

  function nextStep() {
    setStepIdx((i) => Math.min(i + 1, steps.length - 1))
  }
  function prevStep() {
    setStepIdx((i) => Math.max(i - 1, 0))
  }

  function commit() {
    const a = actions
    const kills = new Set()
    const heals = new Set()
    if (actor && a.mafiaTarget && a.mafiaTarget !== NO_TARGET) kills.add(a.mafiaTarget)
    if (killerSlot && a.killerKind === 'kill' && a.killerTarget) kills.add(a.killerTarget)
    if (shamanSlot && a.shamanKind === 'kill' && a.shamanTarget) kills.add(a.shamanTarget)
    if (doctorSlot && a.doctorTarget && a.doctorTarget !== NO_TARGET) heals.add(a.doctorTarget)
    if (shamanSlot && a.shamanKind === 'heal' && a.shamanTarget) heals.add(a.shamanTarget)

    const died = [...kills].filter((id) => !heals.has(id))

    let policeResult = null
    if (policeSlot && a.policeTarget && a.policeTarget !== NO_TARGET) {
      const target = game.slots.find((s) => s.id === a.policeTarget)
      policeResult = { target: a.policeTarget, faction: target ? ROLE_BY_TYPE[target.type].faction : null }
    }

    const attackers = computeAttackers({ actor, a, killerSlot, shamanSlot })

    const entry = {
      night: game.currentNight,
      actor: actor?.id ?? null,
      mafiaTarget: a.mafiaTarget && a.mafiaTarget !== NO_TARGET ? a.mafiaTarget : null,
      doctorTarget: a.doctorTarget && a.doctorTarget !== NO_TARGET ? a.doctorTarget : null,
      police: policeResult,
      shaman: shamanSlot ? { kind: a.shamanKind, target: a.shamanKind === 'skip' ? null : a.shamanTarget || null } : null,
      killer: killerSlot ? { kind: a.killerKind, target: a.killerKind === 'skip' ? null : a.killerTarget || null } : null,
      died,
      attackers,
      saved: [...heals].filter((id) => kills.has(id)),
    }

    const newShamanUsed = {
      kill: (game.shamanUsed?.kill ?? false) || (shamanSlot && a.shamanKind === 'kill' && !!a.shamanTarget),
      heal: (game.shamanUsed?.heal ?? false) || (shamanSlot && a.shamanKind === 'heal' && !!a.shamanTarget),
    }

    const newLiving = game.living.filter((id) => !died.includes(id))
    const livingMafia = newLiving.filter((id) => ROLE_BY_TYPE[game.slots.find((s) => s.id === id).type].faction === 'mafia').length
    const livingNonMafia = newLiving.length - livingMafia
    const ended = livingMafia === 0 || livingMafia >= livingNonMafia

    const updated = {
      ...game,
      history: [...game.history, entry],
      currentNight: game.currentNight,
      living: newLiving,
      shamanUsed: newShamanUsed,
      phase: ended ? 'ended' : 'day',
    }
    upsertGame(updated)
    onUpdate(updated)
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="mb-6">
        <button onClick={onBack} className="mb-3 text-xs text-neutral-500 hover:text-white">
          ← Games
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-white">{game.name}</h1>
        <div className="text-sm text-neutral-400">
          Night {game.currentNight} · Step {stepIdx + 1} of {steps.length}
        </div>
        <Progress current={stepIdx} total={steps.length} />
      </div>

      <div className="min-h-[260px]">
        {step === 'mafia' && (
          <StepCard
            title="Mafia wakes up"
            who={`${actor.nickname} · ${ROLE_BY_TYPE[actor.type].label}`}
            instruction="Choose victim or no kill."
          >
            <TargetSelect
              value={actions.mafiaTarget}
              onChange={(v) => setField('mafiaTarget', v)}
              options={livingSlots.filter((s) => s.id !== actor.id)}
              placeholder="Choose victim"
              allowNone
              noneLabel="No kill"
            />
          </StepCard>
        )}

        {step === 'doctor' && (
          <StepCard
            title="Doctor wakes up"
            who={`${doctorSlot.nickname} · Doctor`}
            instruction="Choose player to heal."
          >
            <TargetSelect
              value={actions.doctorTarget}
              onChange={(v) => setField('doctorTarget', v)}
              options={livingSlots}
              placeholder="Choose to heal"
              allowNone
              noneLabel="No heal"
            />
          </StepCard>
        )}

        {step === 'police' && (
          <StepCard
            title="Police wakes up"
            who={`${policeSlot.nickname} · Police`}
            instruction="Pick target. Result shown after selection."
          >
            <TargetSelect
              value={actions.policeTarget}
              onChange={(v) => setField('policeTarget', v)}
              options={livingSlots.filter((s) => s.id !== policeSlot.id)}
              placeholder="Choose to check"
              allowNone
              noneLabel="No check"
            />
            {actions.policeTarget && actions.policeTarget !== NO_TARGET && (
              <PoliceResult game={game} targetId={actions.policeTarget} />
            )}
            <PoliceLog game={game} />
          </StepCard>
        )}

        {step === 'medium' && (
          <StepCard
            title="Medium wakes up"
            who={`${mediumSlot.nickname} · Medium`}
            instruction="No action. Wake up, look around, sleep."
          >
            <div className="text-sm text-neutral-500">Nothing to record.</div>
          </StepCard>
        )}

        {step === 'shaman' && (
          <StepCard
            title="Shaman wakes up"
            who={`${shamanSlot.nickname} · Shaman`}
            instruction={`Kill ${game.shamanUsed?.kill ? '✓ used' : 'available'} · Heal ${game.shamanUsed?.heal ? '✓ used' : 'available'}`}
          >
            <div className="mb-3 flex gap-2">
              <KindBtn active={actions.shamanKind === 'skip'} onClick={() => setField('shamanKind', 'skip')}>Skip</KindBtn>
              <KindBtn
                active={actions.shamanKind === 'kill'}
                disabled={!!game.shamanUsed?.kill}
                onClick={() => setField('shamanKind', 'kill')}
              >
                Kill
              </KindBtn>
              <KindBtn
                active={actions.shamanKind === 'heal'}
                disabled={!!game.shamanUsed?.heal}
                onClick={() => setField('shamanKind', 'heal')}
              >
                Heal
              </KindBtn>
            </div>
            {actions.shamanKind !== 'skip' && (
              <TargetSelect
                value={actions.shamanTarget}
                onChange={(v) => setField('shamanTarget', v)}
                options={livingSlots}
                placeholder={`Choose to ${actions.shamanKind}`}
              />
            )}
          </StepCard>
        )}

        {step === 'killer' && (
          <StepCard
            title="Killer wakes up"
            who={`${killerSlot.nickname} · Killer`}
            instruction="Kill or skip."
          >
            <div className="mb-3 flex gap-2">
              <KindBtn active={actions.killerKind === 'skip'} onClick={() => setField('killerKind', 'skip')}>Skip</KindBtn>
              <KindBtn active={actions.killerKind === 'kill'} onClick={() => setField('killerKind', 'kill')}>Kill</KindBtn>
            </div>
            {actions.killerKind === 'kill' && (
              <TargetSelect
                value={actions.killerTarget}
                onChange={(v) => setField('killerTarget', v)}
                options={livingSlots.filter((s) => s.id !== killerSlot.id)}
                placeholder="Choose victim"
              />
            )}
          </StepCard>
        )}

        {step === 'resolve' && (
          <ResolveSummary
            game={game}
            actions={actions}
            actor={actor}
            doctorSlot={doctorSlot}
            policeSlot={policeSlot}
            shamanSlot={shamanSlot}
            killerSlot={killerSlot}
            nameOf={nameOf}
            roleLabel={roleLabel}
          />
        )}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <button
          onClick={prevStep}
          disabled={stepIdx === 0}
          className="rounded-md px-3 py-2 text-sm text-neutral-400 hover:text-white disabled:opacity-30"
        >
          ← Back
        </button>
        {step === 'resolve' ? (
          <button
            onClick={commit}
            className="rounded-lg bg-indigo-500 px-5 py-3 font-medium text-white transition hover:bg-indigo-400"
          >
            Confirm night {game.currentNight}
          </button>
        ) : (
          <button
            onClick={nextStep}
            className="rounded-lg bg-indigo-500 px-5 py-2.5 font-medium text-white transition hover:bg-indigo-400"
          >
            Next →
          </button>
        )}
      </div>

      {game.history.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-3 text-sm uppercase tracking-wide text-neutral-400">History</h2>
          <ul className="space-y-3">
            {game.history.map((h) => (
              <li key={h.night} className="rounded-lg bg-neutral-900 p-4 ring-1 ring-neutral-800">
                <div className="mb-2 text-sm font-medium text-white">Night {h.night}</div>
                <HistoryEntry h={h} nameOf={nameOf} roleLabel={roleLabel} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

function Progress({ current, total }) {
  return (
    <div className="mt-3 flex gap-1">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={
            'h-1 flex-1 rounded-full ' +
            (i < current ? 'bg-indigo-500' : i === current ? 'bg-indigo-300' : 'bg-neutral-800')
          }
        />
      ))}
    </div>
  )
}

function StepCard({ title, who, instruction, children }) {
  return (
    <div className="rounded-2xl bg-neutral-900 p-6 ring-1 ring-neutral-800">
      <div className="text-xs uppercase tracking-wide text-neutral-500">Action</div>
      <div className="mt-1 text-xl font-semibold text-white">{title}</div>
      <div className="mt-1 text-sm text-indigo-300">{who}</div>
      <div className="mt-3 mb-4 text-sm text-neutral-400">{instruction}</div>
      {children}
    </div>
  )
}

function PoliceResult({ game, targetId }) {
  const target = game.slots.find((s) => s.id === targetId)
  if (!target) return null
  const faction = ROLE_BY_TYPE[target.type].faction
  const isMafia = faction === 'mafia'
  return (
    <div className="mt-3 rounded-md bg-neutral-950 p-3 ring-1 ring-neutral-800">
      <div className="text-xs text-neutral-500">Result</div>
      <div className={'mt-1 text-lg font-semibold ' + (isMafia ? 'text-red-400' : 'text-emerald-400')}>
        {factionLabel(faction)}
      </div>
    </div>
  )
}

function PoliceLog({ game }) {
  const checks = game.history.filter((h) => h.police?.target)
  if (checks.length === 0) return null
  return (
    <div className="mt-4 border-t border-neutral-800 pt-3">
      <div className="mb-1 text-xs uppercase tracking-wide text-neutral-500">Past checks</div>
      <ul className="space-y-1 text-sm">
        {checks.map((h) => {
          const target = game.slots.find((s) => s.id === h.police.target)
          return (
            <li key={h.night} className="text-neutral-400">
              N{h.night}: {target?.nickname} →{' '}
              <span className={h.police.faction === 'mafia' ? 'text-red-400' : 'text-emerald-400'}>
                {factionLabel(h.police.faction)}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ResolveSummary({ game, actions, actor, doctorSlot, policeSlot, shamanSlot, killerSlot, nameOf, roleLabel }) {
  const a = actions
  const kills = new Set()
  const heals = new Set()
  if (actor && a.mafiaTarget && a.mafiaTarget !== NO_TARGET) kills.add(a.mafiaTarget)
  if (killerSlot && a.killerKind === 'kill' && a.killerTarget) kills.add(a.killerTarget)
  if (shamanSlot && a.shamanKind === 'kill' && a.shamanTarget) kills.add(a.shamanTarget)
  if (doctorSlot && a.doctorTarget && a.doctorTarget !== NO_TARGET) heals.add(a.doctorTarget)
  if (shamanSlot && a.shamanKind === 'heal' && a.shamanTarget) heals.add(a.shamanTarget)
  const died = [...kills].filter((id) => !heals.has(id))
  const saved = [...heals].filter((id) => kills.has(id))
  const attackers = computeAttackers({ actor, a, killerSlot, shamanSlot })

  return (
    <div className="rounded-2xl bg-neutral-900 p-6 ring-1 ring-neutral-800">
      <div className="text-xs uppercase tracking-wide text-neutral-500">City wakes up</div>
      <div className="mt-1 text-xl font-semibold text-white">Night {game.currentNight} summary</div>

      <ul className="mt-4 space-y-1 text-sm text-neutral-300">
        {a.mafiaTarget && a.mafiaTarget !== NO_TARGET && (
          <li>Mafia targeted <b>{nameOf(a.mafiaTarget)}</b></li>
        )}
        {a.doctorTarget && a.doctorTarget !== NO_TARGET && (
          <li>Doctor healed <b>{nameOf(a.doctorTarget)}</b></li>
        )}
        {a.policeTarget && a.policeTarget !== NO_TARGET && (
          <li>
            Police checked <b>{nameOf(a.policeTarget)}</b> →{' '}
            <span
              className={
                ROLE_BY_TYPE[game.slots.find((s) => s.id === a.policeTarget).type].faction === 'mafia'
                  ? 'text-red-400'
                  : 'text-emerald-400'
              }
            >
              {factionLabel(ROLE_BY_TYPE[game.slots.find((s) => s.id === a.policeTarget).type].faction)}
            </span>
          </li>
        )}
        {a.shamanKind !== 'skip' && a.shamanTarget && (
          <li>Shaman {a.shamanKind === 'kill' ? 'killed' : 'healed'} <b>{nameOf(a.shamanTarget)}</b></li>
        )}
        {a.killerKind === 'kill' && a.killerTarget && (
          <li>Killer killed <b>{nameOf(a.killerTarget)}</b></li>
        )}
      </ul>

      <div className="mt-4 border-t border-neutral-800 pt-3">
        {died.length > 0 ? (
          <div>
            <div className="mb-1 text-xs uppercase tracking-wide text-red-400">Died</div>
            <ul className="space-y-1 text-sm">
              {died.map((id) => (
                <li key={id} className="text-red-400">
                  <b>{nameOf(id)}</b> ({roleLabel(id)})
                  <div className="text-xs text-neutral-400">
                    killed by {(attackers[id] || []).join(' + ') || 'unknown'}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="text-emerald-400">No one died.</div>
        )}
        {saved.length > 0 && (
          <div className="mt-2 text-xs text-neutral-500">
            Saved by heal: {saved.map(nameOf).join(', ')}
          </div>
        )}
      </div>
    </div>
  )
}

function HistoryEntry({ h, nameOf, roleLabel }) {
  return (
    <ul className="space-y-1 text-sm text-neutral-300">
      {h.mafiaTarget && <li>Mafia targeted <b>{nameOf(h.mafiaTarget)}</b></li>}
      {h.doctorTarget && <li>Doctor healed <b>{nameOf(h.doctorTarget)}</b></li>}
      {h.police?.target && (
        <li>
          Police checked <b>{nameOf(h.police.target)}</b> →{' '}
          <span className={h.police.faction === 'mafia' ? 'text-red-400' : 'text-emerald-400'}>
            {factionLabel(h.police.faction)}
          </span>
        </li>
      )}
      {h.shaman && h.shaman.kind !== 'skip' && (
        <li>Shaman {h.shaman.kind === 'kill' ? 'killed' : 'healed'} <b>{nameOf(h.shaman.target)}</b></li>
      )}
      {h.killer && h.killer.kind === 'kill' && (
        <li>Killer killed <b>{nameOf(h.killer.target)}</b></li>
      )}
      {h.died.length > 0 ? (
        <li>
          <div className="text-xs uppercase tracking-wide text-red-400">Died at night</div>
          <ul className="mt-1 space-y-1">
            {h.died.map((id) => (
              <li key={id} className="text-red-400">
                <b>{nameOf(id)}</b> ({roleLabel(id)})
                <div className="text-xs text-neutral-400">
                  killed by {(h.attackers?.[id] || []).join(' + ') || 'unknown'}
                </div>
              </li>
            ))}
          </ul>
        </li>
      ) : (
        <li className="text-emerald-400">No one died at night</li>
      )}
      {h.dayVote && (
        h.dayVote.voted ? (
          <li className="mt-2">
            <div className="text-xs uppercase tracking-wide text-amber-400">Day vote</div>
            <div className="text-amber-300">
              <b>{nameOf(h.dayVote.voted)}</b> ({roleLabel(h.dayVote.voted)}) eliminated by town
            </div>
          </li>
        ) : (
          <li className="mt-2 text-xs text-neutral-500">Day vote skipped</li>
        )
      )}
    </ul>
  )
}

function DayVote({ game, onBack, onUpdate }) {
  const livingSet = new Set(game.living)
  const livingSlots = game.slots.filter((s) => livingSet.has(s.id))
  const [voted, setVoted] = useState('')
  const nameOf = (id) => game.slots.find((x) => x.id === id)?.nickname ?? '—'
  const roleLabel = (id) => {
    const s = game.slots.find((x) => x.id === id)
    return s ? ROLE_BY_TYPE[s.type].label : ''
  }

  function commit() {
    const skipped = voted === NO_TARGET
    const targetId = !skipped && voted ? voted : null

    const lastIdx = game.history.length - 1
    const last = game.history[lastIdx]
    const newHistory = game.history.slice()
    newHistory[lastIdx] = {
      ...last,
      dayVote: { voted: targetId, skipped },
    }

    const newLiving = targetId ? game.living.filter((id) => id !== targetId) : game.living.slice()
    const livingMafia = newLiving.filter((id) => ROLE_BY_TYPE[game.slots.find((s) => s.id === id).type].faction === 'mafia').length
    const livingNonMafia = newLiving.length - livingMafia
    const ended = livingMafia === 0 || livingMafia >= livingNonMafia

    const updated = {
      ...game,
      history: newHistory,
      living: newLiving,
      currentNight: ended ? game.currentNight : game.currentNight + 1,
      phase: ended ? 'ended' : 'night',
    }
    upsertGame(updated)
    onUpdate(updated)
  }

  const lastEntry = game.history[game.history.length - 1]

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="mb-6">
        <button onClick={onBack} className="mb-3 text-xs text-neutral-500 hover:text-white">
          ← Games
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-white">{game.name}</h1>
        <div className="text-sm text-neutral-400">Day after night {game.currentNight} · Town vote</div>
      </div>

      {lastEntry && (
        <div className="mb-6 rounded-xl bg-neutral-900 p-4 ring-1 ring-neutral-800">
          <div className="text-xs uppercase tracking-wide text-neutral-500">Last night</div>
          {lastEntry.died.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm">
              {lastEntry.died.map((id) => (
                <li key={id} className="text-red-400">
                  <b>{nameOf(id)}</b> ({roleLabel(id)}) — killed by{' '}
                  {(lastEntry.attackers?.[id] || []).join(' + ') || 'unknown'}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-2 text-sm text-emerald-400">No one died.</div>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-neutral-900 p-6 ring-1 ring-neutral-800">
        <div className="text-xs uppercase tracking-wide text-neutral-500">Action</div>
        <div className="mt-1 text-xl font-semibold text-white">Town vote</div>
        <div className="mt-1 mb-4 text-sm text-neutral-400">
          Pick player voted out, or skip if no majority.
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {livingSlots.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => setVoted(s.id)}
                className={
                  'w-full rounded-md px-3 py-2.5 text-left ring-1 transition ' +
                  (voted === s.id
                    ? 'bg-red-500/20 ring-red-500 text-white'
                    : 'bg-neutral-800 ring-neutral-700 text-neutral-200 hover:ring-red-500')
                }
              >
                <div className="font-medium">{s.nickname}</div>
                <div className="text-xs text-neutral-400">{ROLE_BY_TYPE[s.type].label}</div>
              </button>
            </li>
          ))}
          <li>
            <button
              onClick={() => setVoted(NO_TARGET)}
              className={
                'w-full rounded-md px-3 py-2.5 text-left ring-1 transition ' +
                (voted === NO_TARGET
                  ? 'bg-neutral-700 ring-neutral-500 text-white'
                  : 'bg-neutral-800 ring-neutral-700 text-neutral-200 hover:ring-neutral-500')
              }
            >
              <div className="font-medium">Skip vote</div>
              <div className="text-xs text-neutral-400">No one eliminated</div>
            </button>
          </li>
        </ul>
      </div>

      <button
        onClick={commit}
        disabled={!voted}
        className="mt-6 w-full rounded-lg bg-indigo-500 px-5 py-3 font-medium text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {voted === NO_TARGET
          ? 'Confirm skip · go to night ' + (game.currentNight + 1)
          : voted
          ? `Eliminate ${nameOf(voted)} · go to night ${game.currentNight + 1}`
          : 'Pick a target'}
      </button>
    </main>
  )
}

function EndScreen({ game, onBack }) {
  const livingSet = new Set(game.living)
  const livingMafia = game.slots.filter((s) => livingSet.has(s.id) && ROLE_BY_TYPE[s.type].faction === 'mafia')
  const winner = livingMafia.length === 0 ? 'Town wins' : 'Mafia wins'

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <button onClick={onBack} className="mb-3 text-xs text-neutral-500 hover:text-white">
        ← Games
      </button>
      <h1 className="text-2xl font-bold tracking-tight text-white">{game.name}</h1>
      <div className="mt-1 text-sm text-neutral-400">Game over · {game.history.length} night(s) played</div>

      <div className="mt-8 rounded-2xl bg-neutral-900 p-6 text-center ring-1 ring-neutral-800">
        <div className="text-xs uppercase tracking-wide text-neutral-500">Result</div>
        <div className="mt-1 text-3xl font-bold text-white">{winner}</div>
      </div>

      <h2 className="mt-8 mb-2 text-xs uppercase tracking-wide text-neutral-500">Final roster</h2>
      <ul className="space-y-1 text-sm">
        {game.slots.map((s) => {
          const alive = livingSet.has(s.id)
          return (
            <li key={s.id} className={alive ? 'text-white' : 'text-neutral-500 line-through'}>
              {s.nickname} · {ROLE_BY_TYPE[s.type].label} · {factionLabel(ROLE_BY_TYPE[s.type].faction)}
            </li>
          )
        })}
      </ul>
    </main>
  )
}

function TargetSelect({ value, onChange, options, placeholder, allowNone, noneLabel }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md bg-neutral-800 px-3 py-2 text-white ring-1 ring-neutral-700 focus:outline-none focus:ring-indigo-500"
    >
      <option value="">{placeholder}</option>
      {allowNone && <option value={NO_TARGET}>{noneLabel ?? 'None'}</option>}
      {options.map((s) => (
        <option key={s.id} value={s.id}>
          {s.nickname} · {ROLE_BY_TYPE[s.type].label}
        </option>
      ))}
    </select>
  )
}

function KindBtn({ active, disabled, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        'rounded-md px-3 py-1.5 text-sm transition ' +
        (active ? 'bg-indigo-500 text-white' : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700') +
        (disabled ? ' cursor-not-allowed opacity-40' : '')
      }
    >
      {children}
    </button>
  )
}
