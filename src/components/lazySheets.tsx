import { lazy, Suspense, type ComponentProps } from 'react'
import type { AnnouncerSheet } from './AnnouncerSheet'
import type { KudosSheet } from './KudosSheet'
import type { LineChart } from './LineChart'
import type { ParticleFxSheet } from './ParticleFxSheet'
import type { ShareCardSheet } from './ShareCardSheet'

const LazyShareCardInner = lazy(() => import('./ShareCardSheet').then((m) => ({ default: m.ShareCardSheet })))
const LazyParticleFxInner = lazy(() => import('./ParticleFxSheet').then((m) => ({ default: m.ParticleFxSheet })))
const LazyAnnouncerInner = lazy(() => import('./AnnouncerSheet').then((m) => ({ default: m.AnnouncerSheet })))
const LazyKudosInner = lazy(() => import('./KudosSheet').then((m) => ({ default: m.KudosSheet })))
const LazyLineChartInner = lazy(() => import('./LineChart').then((m) => ({ default: m.LineChart })))

export function LazyShareCardSheet(props: ComponentProps<typeof ShareCardSheet>) {
  if (!props.card) return null
  return (
    <Suspense fallback={null}>
      <LazyShareCardInner {...props} />
    </Suspense>
  )
}

export function LazyParticleFxSheet(props: ComponentProps<typeof ParticleFxSheet>) {
  if (!props.open) return null
  return (
    <Suspense fallback={null}>
      <LazyParticleFxInner {...props} />
    </Suspense>
  )
}

export function LazyAnnouncerSheet(props: ComponentProps<typeof AnnouncerSheet>) {
  if (!props.open) return null
  return (
    <Suspense fallback={null}>
      <LazyAnnouncerInner {...props} />
    </Suspense>
  )
}

export function LazyKudosSheet(props: ComponentProps<typeof KudosSheet>) {
  if (!props.open) return null
  return (
    <Suspense fallback={null}>
      <LazyKudosInner {...props} />
    </Suspense>
  )
}

export function LazyLineChart(props: ComponentProps<typeof LineChart>) {
  return (
    <Suspense fallback={<div className="h-44 animate-pulse rounded-2xl bg-surface" aria-hidden />}>
      <LazyLineChartInner {...props} />
    </Suspense>
  )
}
