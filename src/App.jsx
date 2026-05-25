import { useEffect, useState } from 'react'
import GameList from './GameList.jsx'
import GameSetup from './GameSetup.jsx'
import GameNight from './GameNight.jsx'
import { loadGames } from './storage.js'

export default function App() {
  const [openId, setOpenId] = useState(null)
  const [game, setGame] = useState(null)

  useEffect(() => {
    if (!openId) {
      setGame(null)
      return
    }
    const found = loadGames().find((g) => g.id === openId)
    setGame(found ?? null)
  }, [openId])

  if (!openId || !game) {
    return <GameList onOpen={setOpenId} />
  }

  if (game.phase === 'setup-roles' || game.phase === 'setup-assign') {
    return <GameSetup game={game} onBack={() => setOpenId(null)} onUpdate={setGame} />
  }

  return <GameNight game={game} onBack={() => setOpenId(null)} onUpdate={setGame} />
}
