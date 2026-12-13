import React, { useState } from 'react'
import { View } from 'react-native'
import { Text, useScaledFontSize } from './ui/Text'
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg'
import Ionicons from '@expo/vector-icons/Ionicons'
import { theme, CHEER_TYPES } from '../constants'
import { TIGHT_TEXT_SCALE } from '../constants/textSize'
import type { CheerCounts, CheerType, IoniconName } from '../types'

import { radarGeometry } from '../utils/radarGeometry'

/** The drawing's height never changes (no jump when its width is measured); its width follows the card. */
const CHART_SIZE = 280
const N = CHEER_TYPES.length

const CHART_LABEL_OVERRIDES: Partial<Record<string, string>> = { Communication: 'Comm.' }
const CHART_LABELS = CHEER_TYPES.map(kt => CHART_LABEL_OVERRIDES[kt.label] ?? kt.label)

type Props = { counts: CheerCounts }

export function CheerRadarChart({ counts }: Props) {
  const values = CHEER_TYPES.map(kt => counts[kt.type] ?? 0)
  // Labels sit at fixed points around a fixed-size chart, so they grow only a little.
  const svgLabelSize = useScaledFontSize(theme.font.size.xs, TIGHT_TEXT_SCALE)
  // Labels must stay inside the drawing, which clips them (#707: "Passing" and "Serving" were cut
  // 11 px at every width): the chart shrinks to leave room for the widest label at this text size.
  const [measured, setWidth] = useState<number | null>(null)
  const width = measured ?? CHART_SIZE
  const drawing = { width, height: CHART_SIZE }
  const g = radarGeometry({ ...drawing, count: N, labels: CHART_LABELS, fontSize: svgLabelSize })
  const polarXY = (radius: number, i: number) => g.point(radius, i)
  const buildPolygonPoints = (vals: number[]) => vals.map((v, i) => { const { x, y } = polarXY(v * g.r, i); return `${x},${y}` }).join(' ')
  const buildRingPoints = (level: number) => Array.from({ length: N }, (_, i) => { const { x, y } = polarXY(level * g.r, i); return `${x},${y}` }).join(' ')
  const maxCount = Math.max(...values, 1)
  const normalized = values.map(v => v / maxCount)

  const legend = CHEER_TYPES
    .map(kt => ({ ...kt, count: counts[kt.type] ?? 0 }))
    .filter(kt => kt.count > 0)
    .sort((a, b) => b.count - a.count)

  return (
    <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
      {/* The drawing waits for its width (one layout pass), in a box of its final height, so nothing moves when it appears. */}
      <View style={{ alignSelf: 'stretch', alignItems: 'center', minHeight: CHART_SIZE }} onLayout={e => setWidth(Math.min(CHART_SIZE, Math.floor(e.nativeEvent.layout.width)) || CHART_SIZE)}>
      {measured !== null && <Svg width={width} height={CHART_SIZE}>
        {/* Grid rings */}
        {[0.25, 0.5, 0.75, 1].map(level => (
          <Polygon key={level} points={buildRingPoints(level)} fill="none"
            stroke={theme.colors.border} strokeWidth={level === 1 ? 1.5 : 1} />
        ))}

        {/* Axis spokes */}
        {CHEER_TYPES.map((kt, i) => {
          const { x, y } = polarXY(g.r, i)
          return <Line key={kt.type} x1={g.cx} y1={g.cy} x2={x} y2={y} stroke={theme.colors.border} strokeWidth={1} />
        })}

        {/* Filled polygon */}
        <Polygon points={buildPolygonPoints(normalized)}
          fill={theme.colors.primary + '28'} stroke={theme.colors.primary}
          strokeWidth={2} strokeLinejoin="round" />

        {/* Dots */}
        {normalized.map((v, i) => {
          const { x, y } = polarXY(v * g.r, i)
          return <Circle key={i} cx={x} cy={y} r={3.5} fill={theme.colors.primary} />
        })}

        {/* Ring values: each ring is a share of the top count; label the whole-number ones beside the top spoke. */}
        {[0.25, 0.5, 0.75, 1].map(level => {
          const value = maxCount * level
          if (!Number.isInteger(value) || value === 0) return null
          return (
            <SvgText key={`r${level}`} x={g.cx + 4} y={g.cy - level * g.r} alignmentBaseline="middle"
              fontSize={svgLabelSize} fontFamily={theme.fonts.body} fill={theme.colors.subtext}>
              {String(value)}
            </SvgText>
          )
        })}

        {/* Labels */}
        {CHEER_TYPES.map((kt, i) => {
          const { x, y } = polarXY(g.labelR, i)
          return (
            <SvgText key={kt.type} x={x} y={y} textAnchor={g.anchor(i)} alignmentBaseline="middle"
              fontSize={svgLabelSize} fontFamily={theme.fonts.bodySemiBold} fill={theme.colors.subtext}>
              {CHART_LABELS[i]}
            </SvgText>
          )
        })}
      </Svg>}
      </View>

      {/* Legend */}
      {legend.length > 0 && (
        <View style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: theme.spacing.sm,
          marginTop: theme.spacing.sm,
        }}>
          {legend.map(kt => (
            <View key={kt.type} style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: theme.spacing.sm,
              paddingVertical: 4,
              borderRadius: theme.radius.full,
              backgroundColor: theme.colors.primary + '0E',
              borderWidth: 1,
              borderColor: theme.colors.primary + '40',
            }}>
              <Ionicons name={kt.icon as IoniconName} size={12} color={theme.colors.primaryText} />
              <Text style={{ fontSize: theme.font.size.xs, color: theme.colors.subtext }}>
                {kt.label}
              </Text>
              <Text style={{ fontSize: theme.font.size.xs, fontWeight: theme.font.weight.bold, color: theme.colors.primaryText }}>
                {kt.count}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}
