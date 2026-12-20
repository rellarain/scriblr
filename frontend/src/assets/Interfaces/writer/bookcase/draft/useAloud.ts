import { useCallback, useEffect, useRef, useState } from 'react'

// The page read aloud by the computer's own voice, a sentence at a time: `at` is the one being read (or where it was stopped). Pausing keeps the place.
export interface Aloud {
  // Is there a voice at all?
  can: boolean
  on: boolean
  at: number | null
  toggle: () => void
  from: (i: number) => void
  stop: () => void
}
const speech = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null)

export function useAloud(sentences: string[], rate: number): Aloud {
  const [on, setOn] = useState(false)
  const [at, setAt] = useState<number | null>(null)
  const live = useRef({ sentences, rate })
  live.current = { sentences, rate }
  // (A voice that was stopped still says it has ended: only the last one asked for goes on to the next sentence.)
  const turn = useRef(0)
  const say = useCallback((i: number) => {
    const voice = speech()
    if (!voice) return
    turn.current += 1
    const mine = turn.current
    voice.cancel()
    if (i >= live.current.sentences.length) { setOn(false); setAt(null); return }
    const u = new SpeechSynthesisUtterance(live.current.sentences[i])
    u.lang = 'en-US'
    u.rate = live.current.rate
    u.onend = () => { if (turn.current === mine) say(i + 1) }
    u.onerror = () => { if (turn.current === mine) setOn(false) }
    setAt(i)
    setOn(true)
    voice.speak(u)
  }, [])
  const hush = useCallback(() => { turn.current += 1; speech()?.cancel(); setOn(false) }, [])
  const stop = useCallback(() => { hush(); setAt(null) }, [hush])
  useEffect(() => hush, [hush])
  // Another speed is heard from the sentence being read.
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } if (on && at !== null) say(at) }, [rate]) // eslint-disable-line react-hooks/exhaustive-deps
  return { can: speech() !== null, on, at, from: say, stop, toggle: () => { if (on) hush(); else say(at ?? 0) } }
}
