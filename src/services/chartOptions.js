import * as echarts from 'echarts/core'
import {
  BarChart,
  BoxplotChart,
  FunnelChart,
  HeatmapChart,
  LineChart,
  PieChart,
  ScatterChart
} from 'echarts/charts'
import {
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapComponent
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([
  BarChart,
  BoxplotChart,
  FunnelChart,
  HeatmapChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer
])

import { REASON_MAP } from './copy'

export { echarts }

export const C = {
  primary: '#5b6cff',
  primarySoft: '#c7cdff',
  accent: '#ffb020',
  ok: '#2fa37b',
  warn: '#e07a4f',
  violet: '#8b5cf6',
  ink: '#1d2331',
  ink3: '#8b93a7',
  line: '#e8ecf5',
  bg: '#f4f6fb'
}

const FONT =
  '"PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, -apple-system, sans-serif'

const base = {
  textStyle: { fontFamily: FONT, color: C.ink },
  animationDuration: 500
}

const axis = {
  axisLine: { lineStyle: { color: C.line } },
  axisTick: { show: false },
  axisLabel: { color: C.ink3, fontSize: 10 },
  splitLine: { lineStyle: { color: C.line, type: 'dashed' } }
}

const tooltip = {
  backgroundColor: '#fff',
  borderColor: C.line,
  borderWidth: 1,
  textStyle: { color: C.ink, fontSize: 12, fontFamily: FONT },
  extraCssText: 'box-shadow:0 8px 24px rgba(29,35,49,.12);border-radius:10px;'
}

export function startupRing({ rate, onTime, late }) {
  const pct = Math.round((rate ?? 0) * 100)
  return {
    ...base,
    tooltip: { ...tooltip, trigger: 'item', formatter: '{b}：{c} 件（{d}%）' },
    series: [
      {
        type: 'pie',
        radius: ['66%', '88%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
        label: {
          show: true,
          position: 'center',
          formatter: `{a|${pct}%}\n{b|按时启动}`,
          rich: {
            a: { fontSize: 26, fontWeight: 700, color: C.ink, lineHeight: 32 },
            b: { fontSize: 10, color: C.ink3 }
          }
        },
        emphasis: { scale: false },
        labelLine: { show: false },
        data: [
          { value: onTime, name: '按时或提前', itemStyle: { color: C.primary } },
          { value: late, name: '晚于计划', itemStyle: { color: C.primarySoft } }
        ]
      }
    ]
  }
}

export function trendLine({ trend }) {
  return {
    ...base,
    grid: { left: 30, right: 10, top: 16, bottom: 20 },
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      formatter: (ps) => {
        const p = ps[0]
        return p.value == null ? `${p.name}：暂无记录` : `${p.name}<br/>按时启动 ${p.value}%`
      }
    },
    xAxis: { type: 'category', data: trend.map((t) => t.label), ...axis, splitLine: { show: false } },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      ...axis,
      axisLabel: { ...axis.axisLabel, formatter: '{value}%' }
    },
    series: [
      {
        type: 'line',
        data: trend.map((t) => t.rate),
        connectNulls: true,
        smooth: 0.3,
        symbolSize: 6,
        lineStyle: { width: 2, color: C.primary },
        itemStyle: { color: C.primary },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(91,108,255,.22)' },
              { offset: 1, color: 'rgba(91,108,255,.02)' }
            ]
          }
        }
      }
    ]
  }
}

export function histogram({ bins, p50 }) {
  return {
    ...base,
    grid: { left: 34, right: 12, top: 14, bottom: 34 },
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps) => {
        const b = bins[ps[0].dataIndex]
        return `${Math.round(b.from)} ~ ${Math.round(b.to)} 分钟<br/>${ps[0].value} 件`
      }
    },
    xAxis: {
      type: 'category',
      data: bins.map((b) => `${Math.round(b.from)}`),
      ...axis,
      splitLine: { show: false },
      axisLabel: { ...axis.axisLabel, interval: 0, rotate: bins.length > 6 ? 30 : 0 }
    },
    yAxis: { type: 'value', minInterval: 1, ...axis },
    series: [
      {
        type: 'bar',
        data: bins.map((b) => ({
          value: b.count,
          itemStyle: {
            color:
              p50 != null && b.to <= p50
                ? 'rgba(91,108,255,.42)'
                : p50 != null && b.from >= p50
                  ? 'rgba(224,122,79,.55)'
                  : C.primary,
            borderRadius: [4, 4, 0, 0]
          }
        })),
        barMaxWidth: 26
      }
    ]
  }
}

export function box({ stats }) {
  return {
    ...base,
    grid: { left: 34, right: 16, top: 18, bottom: 26 },
    tooltip: {
      ...tooltip,
      trigger: 'item',
      formatter: () => {
        if (!stats) return ''
        return [
          `最少 ${Math.round(stats[0])} 分钟`,
          `下四分位 ${Math.round(stats[1])} 分钟`,
          `中位数 ${Math.round(stats[2])} 分钟`,
          `上四分位 ${Math.round(stats[3])} 分钟`,
          `最多 ${Math.round(stats[4])} 分钟`
        ].join('<br/>')
      }
    },
    xAxis: { type: 'category', data: ['拖延时长'], ...axis, splitLine: { show: false } },
    yAxis: {
      type: 'value',
      ...axis,
      axisLabel: { ...axis.axisLabel, formatter: '{value}′' }
    },
    series: [
      {
        type: 'boxplot',
        data: stats ? [stats] : [],
        boxWidth: [12, 42],
        itemStyle: { color: 'rgba(91,108,255,.16)', borderColor: C.primary, borderWidth: 1.5 },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: C.ok, type: 'dashed', width: 1 },
          label: { formatter: '准时', color: C.ok, fontSize: 10, position: 'insideEndTop' },
          data: [{ yAxis: 0 }]
        }
      }
    ]
  }
}

export function scatter({ points }) {
  const max = Math.max(60, ...points.flat()) * 1.05
  return {
    ...base,
    grid: { left: 40, right: 14, top: 16, bottom: 34 },
    tooltip: {
      ...tooltip,
      trigger: 'item',
      formatter: (p) =>
        p.seriesType === 'line'
          ? ''
          : `预计 ${p.value[0]} 分钟<br/>实际 ${p.value[1]} 分钟`
    },
    xAxis: {
      type: 'value',
      name: '预计 / 分钟',
      nameTextStyle: { color: C.ink3, fontSize: 10 },
      ...axis
    },
    yAxis: {
      type: 'value',
      name: '实际 / 分钟',
      nameTextStyle: { color: C.ink3, fontSize: 10 },
      ...axis
    },
    series: [
      {
        type: 'scatter',
        data: points,
        symbolSize: 9,
        itemStyle: { color: C.violet, opacity: 0.72 }
      },
      {
        type: 'line',
        data: [
          [0, 0],
          [max, max]
        ],
        symbol: 'none',
        silent: true,
        lineStyle: { color: C.ink3, type: 'dashed', width: 1 },
        tooltip: { show: false }
      }
    ]
  }
}

export function reasonBars({ items }) {
  const sorted = [...items].sort((a, b) => a.count - b.count)
  return {
    ...base,
    grid: { left: 96, right: 26, top: 8, bottom: 8 },
    tooltip: { ...tooltip, trigger: 'item', formatter: (p) => `${p.name}<br/>${p.value} 次` },
    xAxis: { type: 'value', minInterval: 1, ...axis, axisLabel: { show: false } },
    yAxis: {
      type: 'category',
      data: sorted.map((i) => i.label),
      ...axis,
      splitLine: { show: false },
      axisLabel: { ...axis.axisLabel, fontSize: 11, color: C.ink }
    },
    series: [
      {
        type: 'bar',
        data: sorted.map((i) => ({
          value: i.count,
          itemStyle: { color: C.primary, borderRadius: [0, 4, 4, 0] }
        })),
        barMaxWidth: 16,
        label: { show: true, position: 'right', color: C.ink3, fontSize: 10 }
      }
    ]
  }
}

export function reasonStack({ byType }) {
  const types = byType.map((t) => t.type.label)
  const reasonIds = []
  for (const t of byType) {
    for (const row of t.rows) {
      if (row.count > 0 && !reasonIds.includes(row.reason.id)) reasonIds.push(row.reason.id)
    }
  }
  const palette = [C.primary, C.violet, C.accent, C.warn, C.ok, '#6fa8dc', '#c78ee0', '#7ac7b1', '#b9c1d6']

  return {
    ...base,
    grid: { left: 30, right: 10, top: 10, bottom: 26 },
    tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'category', data: types, ...axis, splitLine: { show: false } },
    yAxis: { type: 'value', minInterval: 1, ...axis },
    series: reasonIds.map((rid, idx) => {
      const reason = REASON_MAP[rid]
      return {
        name: reason?.label || rid,
        type: 'bar',
        stack: 'reason',
        barMaxWidth: 34,
        itemStyle: { color: palette[idx % palette.length] },
        data: byType.map((t) => t.rows.find((r) => r.reason.id === rid)?.count || 0),
        emphasis: { focus: 'series' }
      }
    })
  }
}

export function heatmap({ cells, max }) {
  const data = cells.map((c) => [c.s - 1, c.d - 1, Math.round(c.avg), c.n])
  return {
    ...base,
    grid: { left: 44, right: 16, top: 12, bottom: 30 },
    tooltip: {
      ...tooltip,
      formatter: (p) =>
        `难度 ${p.value[1] + 1} · 压力 ${p.value[0] + 1}<br/>平均晚 ${p.value[2]} 分钟（${p.value[3]} 件）`
    },
    xAxis: {
      type: 'category',
      data: ['1', '2', '3', '4', '5'],
      name: '压力',
      nameLocation: 'middle',
      nameGap: 20,
      nameTextStyle: { color: C.ink3, fontSize: 10 },
      ...axis,
      splitLine: { show: false }
    },
    yAxis: {
      type: 'category',
      data: ['1', '2', '3', '4', '5'],
      name: '难度',
      nameTextStyle: { color: C.ink3, fontSize: 10 },
      ...axis,
      splitLine: { show: false }
    },
    visualMap: {
      min: 0,
      max: Math.max(30, max),
      orient: 'horizontal',
      right: 8,
      bottom: 0,
      itemWidth: 10,
      itemHeight: 56,
      text: ['晚', '准时'],
      textStyle: { color: C.ink3, fontSize: 9 },
      inRange: { color: ['#dfe6ff', '#9fb0ff', '#5b6cff', '#e07a4f'] }
    },
    series: [
      {
        type: 'heatmap',
        data,
        label: { show: true, color: '#fff', fontSize: 10, fontWeight: 600 },
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 6 },
        emphasis: { itemStyle: { shadowBlur: 8, shadowColor: 'rgba(29,35,49,.25)' } }
      }
    ]
  }
}

export function funnel({ stages }) {
  const max = Math.max(1, ...stages.map((s) => s.value))
  return {
    ...base,
    tooltip: { ...tooltip, trigger: 'item', formatter: '{b}：{c}' },
    series: [
      {
        type: 'funnel',
        left: '8%',
        right: '8%',
        top: 8,
        bottom: 8,
        minSize: '30%',
        sort: 'none',
        gap: 4,
        label: {
          show: true,
          position: 'inside',
          color: '#fff',
          fontSize: 11,
          formatter: (p) => `${p.name} ${p.value}`
        },
        itemStyle: { borderWidth: 0, borderRadius: 4 },
        data: stages.map((s, i) => ({
          ...s,
          itemStyle: {
            color: [C.primary, C.violet, C.ok][i],
            opacity: 0.55 + 0.45 * (s.value / max)
          }
        }))
      }
    ]
  }
}