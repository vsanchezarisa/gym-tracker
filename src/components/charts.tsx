import type { KeyboardEvent, PointerEvent } from 'react'
import { shortDate } from '../lib/dates'

const W = 360
const H = 180
const TOP = 12
const BOTTOM = 24
const LEFT = 40

/** Pasos redondos (1, 2, 2.5 o 5 × 10ⁿ) para que el eje se lea sin pensar. */
function ticks(min: number, max: number, count = 3): number[] {
  const raw = (max - min || 1) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = Math.floor(min / step) * step; ; v += step) {
    out.push(Number(v.toFixed(6)))
    if (v >= max) return out
  }
}

interface Props {
  points: { date: string; value: number }[]
  selected: number
  onSelect: (i: number) => void
  format: (n: number) => string
  label: string
}

/** Arrastrar, tocar o usar las flechas selecciona un punto; quien lo usa muestra su valor encima. */
function useSelect({ points, selected, onSelect, format, label }: Props, xs: number[]) {
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W
    let best = 0
    xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[best]! - x)) best = i })
    onSelect(best)
  }
  const p = points[selected]
  return {
    viewBox: `0 0 ${W} ${H}`,
    className: 'block w-full touch-pan-y rounded select-none',
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-valuemin': 0,
    'aria-valuemax': points.length - 1,
    'aria-valuenow': selected,
    'aria-valuetext': p ? `${shortDate(p.date)}: ${format(p.value)}` : undefined,
    onPointerDown: pick,
    onPointerMove: pick,
    onKeyDown: (e: KeyboardEvent) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!d) return
      e.preventDefault()
      onSelect(Math.min(points.length - 1, Math.max(0, selected + d)))
    },
  }
}

function Grid({ values, y, format }: { values: number[]; y: (v: number) => number; format: (n: number) => string }) {
  return values.map((v) => (
    <g key={v}>
      <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} className="stroke-steel" strokeWidth="1" opacity=".6" />
      <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" className="fill-dust text-[11px] tabular-nums">{format(v)}</text>
    </g>
  ))
}

export function BarChart(props: Props) {
  const { points, selected, format } = props
  const scale = ticks(0, Math.max(...points.map((p) => p.value), 1))
  const max = scale[scale.length - 1]!
  const y = (v: number) => TOP + (1 - v / max) * (H - TOP - BOTTOM)
  const slot = (W - LEFT) / points.length
  const bar = Math.min(slot - 2, 24)
  const xs = points.map((_, i) => LEFT + slot * (i + 0.5))
  const svg = useSelect(props, xs)
  return (
    <svg {...svg}>
      <Grid values={scale} y={y} format={format} />
      {points.map((p, i) => {
        const h = y(0) - y(p.value)
        const r = Math.min(4, h, bar / 2)
        const x = xs[i]! - bar / 2
        return h > 0 && (
          <path key={p.date} className="fill-mark" opacity={i === selected ? 1 : 0.5}
            d={`M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />
        )
      })}
      <text x={LEFT} y={H - 6} className="fill-dust text-[11px]">{shortDate(points[0]!.date)}</text>
      <text x={W} y={H - 6} textAnchor="end" className="fill-dust text-[11px]">esta semana</text>
    </svg>
  )
}

export function LineChart(props: Props) {
  const { points, selected, format } = props
  const values = points.map((p) => p.value)
  const scale = ticks(Math.min(...values), Math.max(...values))
  const min = scale[0]!
  const max = scale[scale.length - 1]!
  const y = (v: number) => TOP + (1 - (v - min) / (max - min || 1)) * (H - TOP - BOTTOM)
  const t = points.map((p) => Date.parse(p.date))
  const span = t[t.length - 1]! - t[0]!
  const xs = t.map((v) => (span ? LEFT + 8 + ((v - t[0]!) / span) * (W - LEFT - 16) : (W + LEFT) / 2))
  const svg = useSelect(props, xs)
  const sx = xs[selected]
  const sel = points[selected]
  return (
    <svg {...svg}>
      <Grid values={scale} y={y} format={format} />
      {sx !== undefined && <line x1={sx} x2={sx} y1={TOP} y2={H - BOTTOM} className="stroke-dust" strokeWidth="1" />}
      <polyline fill="none" className="stroke-mark" strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => `${xs[i]},${y(p.value)}`).join(' ')} />
      {sx !== undefined && sel && <circle cx={sx} cy={y(sel.value)} r="5" className="fill-mark stroke-rack" strokeWidth="2" />}
      <text x={LEFT} y={H - 6} className="fill-dust text-[11px]">{shortDate(points[0]!.date)}</text>
      {span > 0 && <text x={W} y={H - 6} textAnchor="end" className="fill-dust text-[11px]">{shortDate(points[points.length - 1]!.date)}</text>}
    </svg>
  )
}
