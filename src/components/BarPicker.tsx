import { useEffect, useId, useRef, useState } from 'react'

export type BarChoice = { time: number; bar: number; preview: string; steps: string[][] }

/** Steps shown per bar: enough to recognise the music, short enough to scan. */
const SHOWN = 3

const label = (c: BarChoice) => `bar ${c.bar}${c.preview ? ` · ${c.preview}` : ''}`

/** A step as its top note (the tune, most often), with the rest of a chord as a count. */
function Preview({ steps }: { steps: string[][] }) {
  if (!steps.length) return <span className="bar-rest">rest</span>
  return (
    <>
      {steps.slice(0, SHOWN).map((names, i) => (
        <span key={i} className="bar-step">
          {names.at(-1)}
          {names.length > 1 && <span className="bar-more">+{names.length - 1}</span>}
        </span>
      ))}
      {steps.length > SHOWN && <span className="bar-rest">…</span>}
    </>
  )
}

/**
 * Where the song starts: a button that opens a short list of bars, each with its first notes.
 * Arrows move, Enter picks, Esc closes; typing a number jumps to that bar.
 * Everything inside has `data-own-keys`, so the page's Space / Tab / Enter shortcuts leave it alone.
 */
export function BarPicker({
  choices,
  value,
  onChange,
}: {
  choices: BarChoice[]
  value: number
  onChange: (time: number) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const current = Math.max(0, choices.findIndex((c) => Math.abs(c.time - value) < 0.001))
  const [active, setActive] = useState(current)
  const typed = useRef({ text: '', at: 0 })
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const selected = choices[current]

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }
  const pick = (i: number) => {
    const c = choices[i]
    if (c) onChange(c.time)
    setOpen(false)
    button.current?.blur() // so Space and Tab go back to playing
  }

  // Opening: start at the chosen bar, with focus in the list.
  useEffect(() => {
    if (!open) return
    setActive(current)
    list.current?.focus()
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, [open])

  // Keep the highlighted bar in view.
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const onListKey = (e: React.KeyboardEvent) => {
    const last = choices.length - 1
    const move: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      PageDown: Math.min(last, active + 8),
      PageUp: Math.max(0, active - 8),
      Home: 0,
      End: last,
    }
    if (e.key in move) {
      setActive(move[e.key]!)
    } else if (e.key === 'Enter' || e.key === ' ') {
      pick(active)
    } else if (e.key === 'Escape') {
      close(true)
    } else if (e.key === 'Tab') {
      close(false)
      return
    } else if (/^\d$/.test(e.key)) {
      // Type a bar number: "1", "12"; a pause starts a new number.
      const now = Date.now()
      const text = (now - typed.current.at < 800 ? typed.current.text : '') + e.key
      typed.current = { text, at: now }
      const n = Number(text)
      const i = choices.findIndex((c) => c.bar >= n)
      setActive(i === -1 ? last : i)
    } else {
      return
    }
    e.preventDefault()
    e.stopPropagation() // Esc here closes the list, not anything else on the page
  }

  return (
    <div className="bar-picker" ref={root} data-own-keys>
      <button
        ref={button}
        type="button"
        className="bar-picker-button"
        data-testid="start-at"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={`song starts at ${selected ? label(selected) : 'bar 1'}`}
        title={selected ? label(selected) : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        bar {selected?.bar ?? 1}
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          className="bar-list"
          role="listbox"
          aria-label="start at bar"
          tabIndex={-1}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onListKey}
        >
          {choices.map((c, i) => (
            <li
              key={c.time}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              aria-label={label(c)}
              title={c.steps.map((n) => n.join('+')).join('  ')}
              className={['bar-option', i === active && 'active', i === current && 'chosen'].filter(Boolean).join(' ')}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              <span className="bar-no">{c.bar}</span>
              <span className="bar-notes">
                <Preview steps={c.steps} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
