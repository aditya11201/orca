import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { startCopilotUsageFetch, type CopilotUsageHost } from './service-copilot-usage-fetch'
import { resolveDeepSeekCycleState, startDeepSeekUsageFetch } from './service-deepseek-usage-fetch'
import { resolveMuseCycleState, startMuseUsageFetch } from './service-muse-usage-fetch'
import {
  startAlibabaTokenPlanCycle,
  type AlibabaTokenPlanCycleHost
} from './service-alibaba-token-plan-usage-fetch'
import type {
  ActiveRateLimitProvider,
  DeepSeekResolvedConfig,
  GatedUsageProvider
} from './service-types'

export type FullCycleBackgroundTasksHost = {
  isProviderUsageEnabled: (provider: GatedUsageProvider) => boolean
  providerUsageAbortSignal: (provider: GatedUsageProvider) => AbortSignal
  hasDisabledMuseOverride: () => boolean
  withFetchingStatus: (
    prev: ProviderRateLimits | null,
    provider: ActiveRateLimitProvider
  ) => ProviderRateLimits
  applyStalePolicy: (
    fresh: ProviderRateLimits,
    prev: ProviderRateLimits | null
  ) => ProviderRateLimits
  trackActiveFailureStreak: (provider: ActiveRateLimitProvider, reading: ProviderRateLimits) => void
  getMuse: () => ProviderRateLimits | null
  setMuse: (next: ProviderRateLimits | null) => void
  getDeepSeek: () => ProviderRateLimits | null
  setDeepSeek: (next: ProviderRateLimits | null) => void
  resolveDeepSeekConfig: () => Promise<DeepSeekResolvedConfig>
  getDeepSeekGeneration: () => number
  getLastDeepSeekConfigHash: () => string
  onDeepSeekConfigChanged: (nextHash: string) => void
  copilotHost: CopilotUsageHost
  alibabaTokenPlanHost: AlibabaTokenPlanCycleHost
}

export function startFullCycleBackgroundTasks(
  host: FullCycleBackgroundTasksHost,
  signal: AbortSignal,
  force?: boolean
): {
  abortAndWait: () => Promise<void>
  restoreIfAborted: () => void
  awaitAndResolve: () => Promise<{
    muse: ProviderRateLimits | null
    deepseek: ProviderRateLimits | null
    copilot: ProviderRateLimits | null
    alibabaTokenPlan: ProviderRateLimits | null
  } | null>
} {
  const museBeforeFetch = host.getMuse()
  const museEnabled = host.isProviderUsageEnabled('muse')
  const museProviderSignal = host.providerUsageAbortSignal('muse')
  const museCycle = new AbortController()
  const museResultPromise = startMuseUsageFetch({
    signal: AbortSignal.any([signal, museProviderSignal, museCycle.signal]),
    enabled: museEnabled,
    previous: museBeforeFetch,
    hasDisabledMuseOverride: host.hasDisabledMuseOverride(),
    withFetchingStatus: (prev) => host.withFetchingStatus(prev, 'muse'),
    onBeforeFetch: host.setMuse
  })

  const deepseekBeforeFetch = host.getDeepSeek()
  const deepseekProviderSignal = host.providerUsageAbortSignal('deepseek')
  const deepseekCycle = new AbortController()
  const deepseekTask = startDeepSeekUsageFetch({
    signal: AbortSignal.any([signal, deepseekProviderSignal, deepseekCycle.signal]),
    enabled: host.isProviderUsageEnabled('deepseek'),
    rateLimitedUntilMs: !force ? deepseekBeforeFetch?.usageMetadata?.retryAtMs : undefined,
    previous: deepseekBeforeFetch,
    resolveConfig: host.resolveDeepSeekConfig,
    getGeneration: host.getDeepSeekGeneration,
    getLastConfigHash: host.getLastDeepSeekConfigHash,
    onConfigChanged: host.onDeepSeekConfigChanged,
    withFetchingStatus: (prev) => host.withFetchingStatus(prev, 'deepseek'),
    onBeforeFetch: host.setDeepSeek,
    getCurrent: host.getDeepSeek
  })

  const copilotTask = startCopilotUsageFetch(host.copilotHost, signal)
  const alibabaTask = startAlibabaTokenPlanCycle(host.alibabaTokenPlanHost, signal, force)

  const restoreIfAborted = (): void => {
    deepseekTask.restoreIfAborted()
    alibabaTask.restoreIfAborted()
  }

  return {
    abortAndWait: async () => {
      museCycle.abort()
      deepseekCycle.abort()
      copilotTask.abort()
      alibabaTask.abort()
      await Promise.all([
        museResultPromise,
        deepseekTask.promise,
        copilotTask.promise,
        alibabaTask.promise
      ])
      restoreIfAborted()
    },
    restoreIfAborted,
    awaitAndResolve: async () => {
      const [museSettled, deepseekFetch, copilotSettled, alibabaFetch] = await Promise.all([
        museResultPromise,
        deepseekTask.promise,
        copilotTask.promise,
        alibabaTask.promise
      ])
      if (signal.aborted) {
        restoreIfAborted()
        return null
      }
      const muse = resolveMuseCycleState({
        museEnabledAtStart: museEnabled,
        museEnabledNow: host.isProviderUsageEnabled('muse'),
        aborted: museProviderSignal.aborted,
        settled: museSettled,
        beforeFetch: museBeforeFetch,
        current: host.getMuse(),
        hasDisabledMuseOverride: host.hasDisabledMuseOverride(),
        applyStalePolicy: host.applyStalePolicy,
        onSettled: (reading) => host.trackActiveFailureStreak('muse', reading)
      })
      const deepseek = resolveDeepSeekCycleState({
        enabledNow: host.isProviderUsageEnabled('deepseek'),
        aborted: deepseekProviderSignal.aborted,
        currentGeneration: host.getDeepSeekGeneration(),
        fetchGeneration: deepseekFetch.generation,
        configChanged: deepseekFetch.configChanged,
        skipped: deepseekFetch.skipped,
        settled: deepseekFetch.settled,
        beforeFetch: deepseekBeforeFetch,
        current: host.getDeepSeek(),
        applyStalePolicy: host.applyStalePolicy,
        onSettled: (reading) => host.trackActiveFailureStreak('deepseek', reading)
      })
      const copilot = copilotTask.resolve(copilotSettled)
      const alibabaTokenPlan = alibabaTask.resolve(alibabaFetch)
      return { muse, deepseek, copilot, alibabaTokenPlan }
    }
  }
}
