import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native'
import type { GestureResponderEvent, LayoutChangeEvent } from 'react-native'
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg'
import { theme } from '../../constants'
import { TIGHT_TEXT_SCALE } from '../../constants/textSize'
import { Text, useScaledFontSize } from '../ui/Text'
import { axisTicks, axisTop } from '../../utils/metrics'
import { keyStep, nearestIndex, readout } from '../../utils/chartScrub'
import type { ChartReadoutProps, ChartScrubProps, ChartScrubProviderProps, ScrubLayerProps } from '../../types'

type LineProps = {
  values: readonly number[]
  height: number
  color: string
  /** What the chart shows, for screen readers. */
  label: string
  /** Mark the highest point. */
  markMax?: boolean
  /** Mark the last point (Live: "now"). */
  markLast?: boolean
  /** Under the left and right ends of the x axis ("Nov 1" / "Nov 7", "60 min ago" / "now"). */
  xLabels?: readonly [string, string]
} & ChartScrubProps

type BarProps = {
  values: readonly (number | null)[]
  height: number
  color: string
  label: string
  xLabels?: readonly [string, string]
} & ChartScrubProps

/**
 * The moment every graph on a metrics tab reads (#604): drag one and the others follow, as long as
 * they plot the same points. Lifting the finger keeps it; a tap off the graphs goes back to the latest.
 */
type ScrubState = { index: number | null; count: number; set: (index: number | null, count: number) => void }
const ScrubContext = createContext<ScrubState | null>(null)

export function ChartScrubProvider({ children }: ChartScrubProviderProps) {
  const [state, setState] = useState<{ index: number | null; count: number }>({ index: null, count: 0 })
  const set = useCallback((index: number | null, count: number) => setState(prev => (prev.index === index && prev.count === count ? prev : { index, count })), [])
  const value = useMemo(() => ({ ...state, set }), [state, set])
  return (
    <ScrubContext.Provider value={value}>
      <Pressable accessible={false} onPress={() => set(null, 0)} style={styles.tapAway}>{children}</Pressable>
    </ScrubContext.Provider>
  )
}

/** The picked point for a chart of `count` points (shared on a tab, else its own). */
function useScrubIndex(count: number): [number | null, (i: number | null) => void] {
  const ctx = useContext(ScrubContext)
  const [own, setOwn] = useState<number | null>(null)
  const setShared = useCallback((i: number | null) => ctx?.set(i, count), [ctx, count])
  if (!ctx) return [own, setOwn]
  return [ctx.count === count ? ctx.index : null, setShared]
}

/**
 * A transparent layer over the plot that reads it: drag sideways (or press and slide) on touch,
 * hover with a mouse, arrows on a keyboard. Up/down still scrolls: on the web the layer allows
 * vertical panning (`touch-action: pan-y`), and on phones the scroll view takes the touch back.
 */
function ScrubLayer({ plotLeft, plotWidth, count, kind, index, onPick, name }: ScrubLayerProps) {
  const latest = useRef({ plotLeft, plotWidth, count, kind, onPick })
  latest.current = { plotLeft, plotWidth, count, kind, onPick }
  const pick = (x: number) => {
    const l = latest.current
    const i = nearestIndex(x, l.plotLeft, l.plotWidth, l.count, l.kind)
    if (i !== null) l.onPick(i)
  }
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: (e: GestureResponderEvent) => pick(e.nativeEvent.locationX),
    onPanResponderMove: (e: GestureResponderEvent) => pick(e.nativeEvent.locationX),
    onPanResponderTerminationRequest: () => true,
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const web = Platform.OS === 'web'
    ? {
        onPointerMove: (e: { nativeEvent: { offsetX?: number; pointerType?: string } }) => {
          if (e.nativeEvent.pointerType === 'mouse' && typeof e.nativeEvent.offsetX === 'number') pick(e.nativeEvent.offsetX)
        },
        onKeyDown: (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
          const next = keyStep(index, count, e.nativeEvent.key)
          if (next !== undefined) { e.preventDefault?.(); onPick(next) }
        },
        focusable: true,
      }
    : {}
  return (
    <View
      {...responder.panHandlers}
      {...(web as object)}
      style={[StyleSheet.absoluteFill, web ? styles.webPan : null]}
      accessibilityHint="Drag along the graph to read each point"
      testID={name ? `metric-plot-${name}` : undefined}
    />
  )
}

/** The chart's header: the picked point's value and when, or the latest. Read aloud as it moves. */
function Readout({ values, labels, index, name, format }: ChartReadoutProps) {
  const r = readout(values, labels, index, format)
  if (!r) return null
  return (
    <View style={styles.readout} accessibilityLiveRegion="polite" testID={name ? `metric-value-${name}` : undefined}>
      <Text style={styles.readoutValue} accessibilityLabel={`${r.when}: ${r.value}`}>{r.value}</Text>
      <Text style={styles.readoutWhen}>{r.latest ? `Latest · ${r.when}` : r.when}</Text>
    </View>
  )
}

/** Width of the parent, measured once laid out (charts draw nothing until then). */
function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0)
  return [width, e => setWidth(Math.round(e.nativeEvent.layout.width))]
}

/** Room beside the plot, and the least room above the top gridline and below the bottom one. */
const PAD = 7

/**
 * The y axis both charts share: counts from 0 to `axisTop(max)`, gridlines at `axisTicks`,
 * each labelled on the left, and the plot area to the right of the labels.
 */
function useAxis(max: number, width: number, height: number) {
  const fontSize = useScaledFontSize(theme.font.size.xs, TIGHT_TEXT_SCALE)
  const top = axisTop(max)
  const ticks = axisTicks(max)
  // Digits are about 0.6 em wide; leave a gap between the label and the plot.
  const gutter = Math.ceil(String(top).length * fontSize * 0.62) + theme.spacing.sm
  // Above the top gridline and below the bottom one: half a label's line, so the end labels
  // aren't clipped at bigger text sizes (#707: "20" was cut 4 px at Extra large).
  const padY = Math.max(PAD, Math.ceil(fontSize * 0.8))
  const plotH = height - padY * 2
  const y = (v: number) => padY + plotH * (1 - v / top)
  const grid = ticks.map(t => (
    <Line key={`g${t}`} x1={gutter} y1={y(t)} x2={width} y2={y(t)}
      stroke={t === 0 ? theme.colors.border : theme.colors.borderSoft} strokeWidth={1} strokeDasharray={t === 0 ? undefined : '3 4'} />
  ))
  const labels = ticks.map(t => (
    <SvgText key={`l${t}`} x={gutter - theme.spacing.xs - 2} y={y(t)} textAnchor="end" alignmentBaseline="middle"
      fontSize={fontSize} fontFamily={theme.fonts.body} fill={theme.colors.subtext}>
      {String(t)}
    </SvgText>
  ))
  return { gutter, y, plotH, padY, grid, labels }
}

function XLabels({ labels, gutter }: { labels?: readonly [string, string]; gutter: number }) {
  if (!labels) return null
  return (
    <View style={[styles.xRow, { paddingLeft: gutter }]}>
      <Text style={styles.xLabel}>{labels[0]}</Text>
      <Text style={styles.xLabel}>{labels[1]}</Text>
    </View>
  )
}

/** A line over evenly spaced values, on a 0-based count axis labelled on the left. */
export function MetricLineChart({ values, height, color, label, markMax, markLast, xLabels, pointLabels, name, format }: LineProps) {
  const [width, onLayout] = useWidth()
  const axis = useAxis(Math.max(0, ...values), width, height)
  const plotW = width - axis.gutter - PAD
  const step = values.length > 1 ? plotW / (values.length - 1) : 0
  const pts = values.map((v, i) => ({ x: axis.gutter + PAD / 2 + i * step, y: axis.y(v) }))
  const maxIndex = values.indexOf(Math.max(...values))
  const [picked, setPicked] = useScrubIndex(values.length)
  const scrub = !!pointLabels && pointLabels.length === values.length
  const at = scrub && picked !== null ? pts[picked] : null
  const mark = at ?? (markLast ? pts[pts.length - 1] : markMax && maxIndex >= 0 ? pts[maxIndex] : null)
  return (
    <View accessible={!scrub} accessibilityRole={scrub ? undefined : 'image'} accessibilityLabel={label}>
      {scrub ? <Readout values={values} labels={pointLabels} index={picked} name={name} format={format} /> : null}
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 && values.length > 0 && (
          <Svg width={width} height={height}>
            {axis.grid}
            {axis.labels}
            <Polyline
              points={pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {at && <Line x1={at.x} y1={axis.padY} x2={at.x} y2={height - axis.padY} stroke={theme.colors.subtext} strokeWidth={1} strokeDasharray="4 4" />}
            {mark && <Circle cx={mark.x} cy={mark.y} r={at ? 5 : 4} fill={color} />}
          </Svg>
        )}
        {scrub && width > 0 ? <ScrubLayer plotLeft={axis.gutter + PAD / 2} plotWidth={plotW} count={values.length} kind="line" index={picked} onPick={setPicked} name={name} /> : null}
      </View>
      <XLabels labels={xLabels} gutter={axis.gutter} />
    </View>
  )
}

/** One bar per value on a 0-based count axis labelled on the left; a null value leaves its slot empty. */
export function MetricBarChart({ values, height, color, label, xLabels, pointLabels, name, format }: BarProps) {
  const [width, onLayout] = useWidth()
  const axis = useAxis(Math.max(0, ...values.map(v => v ?? 0)), width, height)
  const slot = values.length ? (width - axis.gutter) / values.length : 0
  const barW = Math.max(2, Math.min(14, slot * 0.7))
  const [picked, setPicked] = useScrubIndex(values.length)
  const scrub = !!pointLabels && pointLabels.length === values.length
  const active = scrub ? picked : null
  return (
    <View accessible={!scrub} accessibilityRole={scrub ? undefined : 'image'} accessibilityLabel={label}>
      {scrub ? <Readout values={values} labels={pointLabels} index={picked} name={name} format={format} /> : null}
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 && (
          <Svg width={width} height={height}>
            {axis.grid}
            {axis.labels}
            {values.map((v, i) => {
              if (v === null || v <= 0) return null
              const h = Math.max(2, axis.y(0) - axis.y(v))
              // The picked bar stays solid; the others fade (#604).
              return <Rect key={i} x={axis.gutter + i * slot + (slot - barW) / 2} y={axis.y(0) - h} width={barW} height={h} rx={2} fill={color} opacity={active === null || active === i ? 1 : 0.35} />
            })}
            {active !== null && <Line x1={axis.gutter + active * slot + slot / 2} y1={axis.padY} x2={axis.gutter + active * slot + slot / 2} y2={height - axis.padY} stroke={theme.colors.subtext} strokeWidth={1} strokeDasharray="4 4" />}
          </Svg>
        )}
        {scrub && width > 0 ? <ScrubLayer plotLeft={axis.gutter} plotWidth={width - axis.gutter} count={values.length} kind="bar" index={picked} onPick={setPicked} name={name} /> : null}
      </View>
      <XLabels labels={xLabels} gutter={axis.gutter} />
    </View>
  )
}

const styles = StyleSheet.create({
  tapAway: Platform.select({ web: { cursor: 'auto' } as object, default: {} }),
  webPan: Platform.select({ web: { touchAction: 'pan-y', cursor: 'crosshair', outlineStyle: 'none' } as object, default: {} }),
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm, marginBottom: theme.spacing.xs },
  readoutValue: { fontFamily: theme.fonts.display, fontSize: theme.font.size.lg, color: theme.colors.text },
  readoutWhen: { flexShrink: 1, fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext },
  xRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs },
  xLabel: { fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext },
})
