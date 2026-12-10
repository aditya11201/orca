import { createHash } from 'node:crypto'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import {
  settleSiblingProviderFetch,
  settleSiblingProviderResult,
  type SettledProviderResult
} from './service-sibling-provider-result'
import type { AlibabaTokenPlanResolvedConfig } from './service-types'

export function hashAlibabaTokenPlanConfig(result: AlibabaTokenPlanResolvedConfig): string {
  const { region, cookie } = result.config
  return cookie
    ? `${region}|${createHash('sha256').update(cookie).digest('hex')}`
    : `${region}|${result.error ?? ''}`
}

function makeAlibabaTokenPlanCredentialError(message: string): ProviderRateLimits {
  return {
    provider: 'alibaba-token-plan',
    session: null,
    weekly: null,
    monthly: null,
    monthlyCredits: null,
    updatedAt: Date.now(),
    error: message,
    status: 'error',
    usageMetadata: { failureKind: 'keychain-unavailable', source: 'web' }
  }
}

export function fetchAlibabaTokenPlanFromConfig(
  resolved: AlibabaTokenPlanResolvedConfig,
  signal: AbortSignal
): Promise<SettledProviderResult> {
  if (resolved.error) {
    return settleSiblingProviderFetch(
      Promise.resolve(makeAlibabaTokenPlanCredentialError(resolved.error))
    )
  }
  return settleSiblingProviderFetch(
    import('../providers/alibaba-token-plan/alibaba-token-plan-fetcher').then(
      ({ fetchAlibabaTokenPlanRateLimits }) =>
        signal.aborted
          ? providerDisabledUsageSnapshot('alibaba-token-plan')
          : fetchAlibabaTokenPlanRateLimits({
              cookie: resolved.config.cookie || null,
              region: resolved.config.region,
              signal
            })
    )
  )
}

export function startAlibabaTokenPlanUsageFetch(options: {
  signal: AbortSignal
  enabled: boolean
  rateLimitedUntilMs?: number
  previous: ProviderRateLimits | null
  resolveConfig: () => Promise<AlibabaTokenPlanResolvedConfig>
  getGeneration: () => number
  getLastConfigHash: () => string
  onConfigChanged: (nextHash: string) => void
  withFetchingStatus: (previous: ProviderRateLimits | null) => ProviderRateLimits
  onBeforeFetch: (beforeFetch: ProviderRateLimits | null) => void
  getCurrent: () => ProviderRateLimits | null
}): {
  promise: Promise<{
    settled: SettledProviderResult
    generation: number
    configChanged: boolean
    skipped: boolean
  }>
  restoreIfAborted: () => void
} {
  let publishedGen: number | null = null
  const restoreIfAborted = (): void => {
    if (
      publishedGen !== null &&
      publishedGen === options.getGeneration() &&
      options.getCurrent()?.status === 'fetching'
    ) {
      options.onBeforeFetch(options.previous)
    }
  }
  if (!options.enabled) {
    const disabled = providerDisabledUsageSnapshot('alibaba-token-plan')
    if (disabled !== options.previous) {
      options.onBeforeFetch(disabled)
    }
    return {
      promise: Promise.resolve({
        settled: { status: 'fulfilled', value: disabled },
        generation: options.getGeneration(),
        configChanged: false,
        skipped: true
      }),
      restoreIfAborted
    }
  }
  const genAtStart = options.getGeneration()
  const promise = options.resolveConfig().then(async (resolved) => {
    if (options.signal.aborted || genAtStart !== options.getGeneration()) {
      return {
        settled: {
          status: 'fulfilled' as const,
          value: providerDisabledUsageSnapshot('alibaba-token-plan')
        },
        generation: genAtStart,
        configChanged: false,
        skipped: true
      }
    }
    const nextHash = hashAlibabaTokenPlanConfig(resolved)
    const configChanged = nextHash !== options.getLastConfigHash()
    if (!configChanged && options.rateLimitedUntilMs && Date.now() < options.rateLimitedUntilMs) {
      return {
        settled: {
          status: 'fulfilled' as const,
          value: options.previous ?? providerDisabledUsageSnapshot('alibaba-token-plan')
        },
        generation: genAtStart,
        configChanged: false,
        skipped: true
      }
    }
    if (configChanged) {
      options.onConfigChanged(nextHash)
    }
    const generation = options.getGeneration()
    const before = options.withFetchingStatus(configChanged ? null : options.previous)
    publishedGen = generation
    options.onBeforeFetch(before)
    const settled = await fetchAlibabaTokenPlanFromConfig(resolved, options.signal)
    return { settled, generation, configChanged, skipped: false }
  })
  return { promise, restoreIfAborted }
}

export function resolveAlibabaTokenPlanCycleState(options: {
  enabledNow: boolean
  aborted: boolean
  currentGeneration: number
  fetchGeneration: number
  configChanged: boolean
  skipped: boolean
  settled: SettledProviderResult
  beforeFetch: ProviderRateLimits | null
  current: ProviderRateLimits | null
  applyStalePolicy: (
    fresh: ProviderRateLimits,
    previous: ProviderRateLimits | null
  ) => ProviderRateLimits
  onSettled: (reading: ProviderRateLimits) => void
}): ProviderRateLimits | null {
  if (!options.enabledNow) {
    return providerDisabledUsageSnapshot('alibaba-token-plan')
  }
  const shouldApply =
    !options.skipped && !options.aborted && options.fetchGeneration === options.currentGeneration
  if (!shouldApply) {
    return options.current
  }
  const reading = settleSiblingProviderResult('alibaba-token-plan', options.settled)
  options.onSettled(reading)
  return options.configChanged ? reading : options.applyStalePolicy(reading, options.beforeFetch)
}

export type AlibabaTokenPlanCycleHost = {
  isEnabled: () => boolean
  providerSignal: () => AbortSignal
  resolveConfig: () => Promise<AlibabaTokenPlanResolvedConfig>
  getGeneration: () => number
  getLastConfigHash: () => string
  onConfigChanged: (nextHash: string) => void
  withFetchingStatus: (previous: ProviderRateLimits | null) => ProviderRateLimits
  getCurrent: () => ProviderRateLimits | null
  setCurrent: (next: ProviderRateLimits | null) => void
  applyStalePolicy: (
    fresh: ProviderRateLimits,
    previous: ProviderRateLimits | null
  ) => ProviderRateLimits
  trackFailureStreak: (reading: ProviderRateLimits) => void
}

export function startAlibabaTokenPlanCycle(
  host: AlibabaTokenPlanCycleHost,
  cycleSignal: AbortSignal,
  force?: boolean
): {
  promise: Promise<{
    settled: SettledProviderResult
    generation: number
    configChanged: boolean
    skipped: boolean
  }>
  abort: () => void
  restoreIfAborted: () => void
  resolve: (result: {
    settled: SettledProviderResult
    generation: number
    configChanged: boolean
    skipped: boolean
  }) => ProviderRateLimits | null
} {
  const beforeFetch = host.getCurrent()
  const providerSignal = host.providerSignal()
  const localAbort = new AbortController()
  const task = startAlibabaTokenPlanUsageFetch({
    signal: AbortSignal.any([cycleSignal, providerSignal, localAbort.signal]),
    enabled: host.isEnabled(),
    rateLimitedUntilMs: !force ? beforeFetch?.usageMetadata?.retryAtMs : undefined,
    previous: beforeFetch,
    resolveConfig: host.resolveConfig,
    getGeneration: host.getGeneration,
    getLastConfigHash: host.getLastConfigHash,
    onConfigChanged: host.onConfigChanged,
    withFetchingStatus: host.withFetchingStatus,
    onBeforeFetch: host.setCurrent,
    getCurrent: host.getCurrent
  })
  return {
    promise: task.promise,
    abort: () => localAbort.abort(),
    restoreIfAborted: task.restoreIfAborted,
    resolve: (fetched) =>
      resolveAlibabaTokenPlanCycleState({
        enabledNow: host.isEnabled(),
        aborted: providerSignal.aborted,
        currentGeneration: host.getGeneration(),
        fetchGeneration: fetched.generation,
        configChanged: fetched.configChanged,
        skipped: fetched.skipped,
        settled: fetched.settled,
        beforeFetch,
        current: host.getCurrent(),
        applyStalePolicy: host.applyStalePolicy,
        onSettled: host.trackFailureStreak
      })
  }
}
