import type {
  AlibabaTokenPlanCredits,
  ProviderRateLimits,
  RateLimitWindow,
  UsageRateLimitFailureKind
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { parseUsageNumber } from '../usage-number'

export const SESSION_EXPIRED_ERROR =
  'Alibaba Token Plan session expired. Replace the cookie in Settings.'

type PlainObject = Record<string, unknown>

export function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function makeAlibabaTokenPlanFailure(
  error: string | null,
  failureKind: UsageRateLimitFailureKind,
  status: 'error' | 'unavailable' = 'error',
  extra?: { retryAtMs?: number }
): ProviderRateLimits {
  return {
    provider: 'alibaba-token-plan',
    session: null,
    weekly: null,
    monthly: null,
    monthlyCredits: null,
    updatedAt: Date.now(),
    error,
    status,
    usageMetadata: {
      source: 'web',
      failureKind,
      credentialSource: 'session-cookie',
      ...(extra?.retryAtMs ? { retryAtMs: extra.retryAtMs } : {})
    }
  }
}

function normalizeUsedPercent(raw: unknown): number | null {
  const value = parseUsageNumber(raw)
  if (value === null) {
    return null
  }
  const scaled = value > 0 && value <= 1 ? value * 100 : value
  return Math.min(100, Math.max(0, scaled))
}

function normalizeResetTimeMs(raw: unknown): number | null {
  const value = parseUsageNumber(raw)
  if (value === null || value <= 0) {
    return null
  }
  return Math.round(value < 1e10 ? value * 1000 : value)
}

function parseWindow(
  source: PlainObject,
  percentKey: string,
  resetKey: string,
  windowMinutes: number
): RateLimitWindow | null {
  const usedPercent = normalizeUsedPercent(source[percentKey])
  if (usedPercent === null) {
    return null
  }
  return {
    usedPercent,
    windowMinutes,
    resetsAt: normalizeResetTimeMs(source[resetKey]),
    resetDescription: null
  }
}

function parseMonthlyCredits(source: PlainObject): AlibabaTokenPlanCredits | null {
  const used = parseUsageNumber(source.per1MonthUsedCredits)
  const total = parseUsageNumber(source.per1MonthTotalCredits)
  if (used === null || total === null || used < 0 || total <= 0) {
    return null
  }
  return { used, total }
}

const LOGIN_REQUIRED_ERROR_CODES = new Set([
  'CONSOLENEEDLOGIN',
  'BAILIANGATEWAY.LOGIN.NOTLOGINED',
  'NO_LOGIN'
])

function isLoginRequiredCode(value: unknown): boolean {
  return typeof value === 'string' && LOGIN_REQUIRED_ERROR_CODES.has(value.trim().toUpperCase())
}

function hasLoginRequiredError(envelope: PlainObject): boolean {
  if (isLoginRequiredCode(envelope.code) || isLoginRequiredCode(envelope.errorCode)) {
    return true
  }
  if (isPlainObject(envelope.data)) {
    return isLoginRequiredCode(envelope.data.errorCode) || isLoginRequiredCode(envelope.data.code)
  }
  return false
}

function unwrapUsagePayload(
  envelope: unknown
): { payload: PlainObject } | { failure: ProviderRateLimits } {
  if (!isPlainObject(envelope)) {
    return {
      failure: makeAlibabaTokenPlanFailure(
        'Alibaba Token Plan returned an invalid usage payload',
        'parse'
      )
    }
  }
  if (hasLoginRequiredError(envelope)) {
    return { failure: makeAlibabaTokenPlanFailure(SESSION_EXPIRED_ERROR, 'stale-token') }
  }
  if (!isPlainObject(envelope.data)) {
    return {
      failure: makeAlibabaTokenPlanFailure(
        'Alibaba Token Plan returned an invalid usage payload',
        'parse'
      )
    }
  }
  if (envelope.successResponse === false || envelope.data.success === false) {
    return {
      failure: makeAlibabaTokenPlanFailure(
        'Alibaba Token Plan usage data is unavailable',
        'usage-unavailable'
      )
    }
  }

  let current: PlainObject = envelope.data
  if (typeof current.Data === 'string') {
    let decoded: unknown
    try {
      decoded = JSON.parse(current.Data)
    } catch {
      return {
        failure: makeAlibabaTokenPlanFailure(
          'Alibaba Token Plan returned malformed nested usage JSON',
          'parse'
        )
      }
    }
    if (isPlainObject(decoded)) {
      current = decoded
    }
  } else if (isPlainObject(current.Data)) {
    current = current.Data
  }

  if (isPlainObject(current.DataV2) && isPlainObject(current.DataV2.data)) {
    current = current.DataV2.data
  }
  if (isPlainObject(current.data)) {
    current = current.data
  }
  return { payload: current }
}

export function parseAlibabaTokenPlanEnvelope(envelope: unknown): ProviderRateLimits {
  const unwrapped = unwrapUsagePayload(envelope)
  if ('failure' in unwrapped) {
    return unwrapped.failure
  }

  const session = parseWindow(unwrapped.payload, 'per5HourPercentage', 'per5HourResetTime', 300)
  const weekly = parseWindow(unwrapped.payload, 'per1WeekPercentage', 'per1WeekResetTime', 10_080)
  const monthly = parseWindow(
    unwrapped.payload,
    'per1MonthPercentage',
    'per1MonthResetTime',
    43_200
  )

  if (!session && !weekly && !monthly) {
    return makeAlibabaTokenPlanFailure(
      'Alibaba Token Plan usage data is unavailable',
      'usage-unavailable'
    )
  }

  return {
    provider: 'alibaba-token-plan',
    session,
    weekly,
    monthly,
    monthlyCredits: parseMonthlyCredits(unwrapped.payload),
    updatedAt: Date.now(),
    error: null,
    status: 'ok',
    usageMetadata: {
      source: 'web',
      lastSuccessfulSource: 'web',
      credentialSource: 'session-cookie'
    }
  }
}
