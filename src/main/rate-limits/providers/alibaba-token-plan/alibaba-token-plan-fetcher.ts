import { randomUUID } from 'node:crypto'
import type {
  AlibabaTokenPlanRegion,
  ProviderRateLimits
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  readFetchResponseJsonWithinLimit,
  readFetchResponseTextWithinLimit
} from '../../../../shared/network/fetch-response-body'
import { withConfiguredProxyEnv } from '../../../network/configured-proxy-child-env'
import { fetchWithNodeEnvProxy } from '../../../network/node-env-proxy-fetch'
import { parseUsageRetryAfterMs } from '../usage-retry-after'
import {
  isPlainObject,
  makeAlibabaTokenPlanFailure,
  parseAlibabaTokenPlanEnvelope,
  SESSION_EXPIRED_ERROR
} from './alibaba-token-plan-fetcher-parse'

const REQUEST_TIMEOUT_MS = 15_000
const MAX_RESPONSE_BYTES = 1_048_576
const USAGE_API_NAME = 'zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/usage'
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const CN_SEC_TOKEN_REGEX = /\bSEC_TOKEN\s*:\s*"([^"]+)"/

type RegionConfig = {
  sessionUrl: string
  sessionAccept: string
  usageUrl: string
  origin: string
  usageReferer: string
  action: 'IntlBroadScopeAspnGateway' | 'BroadScopeAspnGateway'
  region: 'ap-southeast-1' | 'cn-beijing'
  buildCornerstoneParam: () => Record<string, string>
}

const REGION_CONFIGS: Record<AlibabaTokenPlanRegion, RegionConfig> = {
  intl: {
    sessionUrl: 'https://home.qwencloud.com/tool/user/info.json',
    sessionAccept: 'application/json, text/plain, */*',
    usageUrl:
      'https://cs-data.qwencloud.com/data/api.json?product=sfm_bailian&action=IntlBroadScopeAspnGateway&api=zeldaHttp.apikeyMgr.%2Ftokenplan%2Fpersonal%2Fapi%2Fv2%2Fusage',
    origin: 'https://home.qwencloud.com',
    usageReferer:
      'https://home.qwencloud.com/analytics/token-plan/individual?region=ap-southeast-1',
    action: 'IntlBroadScopeAspnGateway',
    region: 'ap-southeast-1',
    buildCornerstoneParam: () => ({
      domain: 'home.qwencloud.com',
      consoleSite: 'QWENCLOUD',
      console: 'ONE_CONSOLE',
      xsp_lang: 'en-US',
      protocol: 'V2',
      productCode: 'p_efm'
    })
  },
  cn: {
    sessionUrl: 'https://bailian.console.aliyun.com/cn-beijing?tab=plan',
    sessionAccept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    usageUrl:
      'https://bailian-cs.console.aliyun.com/data/api.json?action=BroadScopeAspnGateway&product=sfm_bailian&api=zeldaHttp.apikeyMgr.%2Ftokenplan%2Fpersonal%2Fapi%2Fv2%2Fusage',
    origin: 'https://bailian.console.aliyun.com',
    usageReferer: 'https://bailian.console.aliyun.com/cn-beijing?tab=plan',
    action: 'BroadScopeAspnGateway',
    region: 'cn-beijing',
    buildCornerstoneParam: () => ({
      protocol: 'https',
      host: 'bailian.console.aliyun.com',
      console: 'BAILIAN_ALIYUN',
      locale: 'zh-CN',
      feTraceId: randomUUID()
    })
  }
}

export type FetchAlibabaTokenPlanRateLimitsInput = {
  cookie: string | null
  region: AlibabaTokenPlanRegion
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

function extractCookieValue(cookieHeader: string, key: string): string | null {
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim()
    const sep = trimmed.indexOf('=')
    if (sep > 0 && trimmed.slice(0, sep).trim() === key) {
      const value = trimmed.slice(sep + 1).trim()
      return value.length > 0 ? value : null
    }
  }
  return null
}

function extractCsrfToken(cookieHeader: string): string | null {
  return (
    extractCookieValue(cookieHeader, 'login_aliyunid_csrf') ??
    extractCookieValue(cookieHeader, 'csrf')
  )
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  parentSignal?: AbortSignal
): Promise<{ response?: Response; timedOut: boolean }> {
  const controller = new AbortController()
  let timedOut = false
  const onParentAbort = (): void => {
    controller.abort(parentSignal?.reason)
  }
  if (parentSignal) {
    if (parentSignal.aborted) {
      return { timedOut: false }
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true })
  }
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException('Request timed out', 'TimeoutError'))
  }, REQUEST_TIMEOUT_MS)

  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal })
    return { response, timedOut: false }
  } catch {
    return { timedOut }
  } finally {
    clearTimeout(timer)
    parentSignal?.removeEventListener('abort', onParentAbort)
  }
}

async function classifyNonOkResponse(response: Response): Promise<ProviderRateLimits> {
  const status = response.status
  const retryAfterMs =
    status === 429 ? parseUsageRetryAfterMs(response.headers.get('retry-after')) : null
  await response.body?.cancel().catch(() => undefined)

  if ((status >= 300 && status < 400) || status === 401 || status === 403) {
    return makeAlibabaTokenPlanFailure(SESSION_EXPIRED_ERROR, 'stale-token')
  }
  if (status === 429) {
    return makeAlibabaTokenPlanFailure(
      'Alibaba Token Plan usage request was rate-limited',
      'rate-limited',
      'error',
      retryAfterMs ? { retryAtMs: Date.now() + retryAfterMs } : undefined
    )
  }
  return makeAlibabaTokenPlanFailure(`Alibaba Token Plan service returned HTTP ${status}`, 'server')
}

async function fetchSessionToken(args: {
  cookie: string
  region: AlibabaTokenPlanRegion
  config: RegionConfig
  signal?: AbortSignal
  fetchImpl: typeof fetch
}): Promise<{ secToken: string } | { failure: ProviderRateLimits }> {
  const result = await fetchWithTimeout(
    args.fetchImpl,
    args.config.sessionUrl,
    {
      method: 'GET',
      headers: {
        Accept: args.config.sessionAccept,
        Cookie: args.cookie,
        Referer: `${args.config.origin}/`,
        'User-Agent': BROWSER_USER_AGENT
      },
      redirect: 'manual',
      credentials: 'omit'
    },
    args.signal
  )

  if (!result.response) {
    return {
      failure: makeAlibabaTokenPlanFailure(
        result.timedOut
          ? 'Alibaba Token Plan session request timed out'
          : 'Alibaba Token Plan session request failed',
        'network'
      )
    }
  }
  if (!result.response.ok) {
    return { failure: await classifyNonOkResponse(result.response) }
  }

  if (args.region === 'intl') {
    let payload: unknown
    try {
      payload = await readFetchResponseJsonWithinLimit<unknown>(result.response, MAX_RESPONSE_BYTES)
    } catch {
      return {
        failure: makeAlibabaTokenPlanFailure(
          'Alibaba Token Plan returned an invalid session payload',
          'parse'
        )
      }
    }
    const secToken =
      isPlainObject(payload) &&
      isPlainObject(payload.data) &&
      typeof payload.data.secToken === 'string'
        ? payload.data.secToken.trim()
        : ''
    return secToken
      ? { secToken }
      : { failure: makeAlibabaTokenPlanFailure(SESSION_EXPIRED_ERROR, 'stale-token') }
  }

  let html: string
  try {
    html = await readFetchResponseTextWithinLimit(result.response, MAX_RESPONSE_BYTES)
  } catch {
    return {
      failure: makeAlibabaTokenPlanFailure(
        'Alibaba Token Plan returned an invalid session page',
        'parse'
      )
    }
  }
  const secToken = CN_SEC_TOKEN_REGEX.exec(html)?.[1]?.trim() ?? ''
  return secToken
    ? { secToken }
    : { failure: makeAlibabaTokenPlanFailure(SESSION_EXPIRED_ERROR, 'stale-token') }
}

export async function fetchAlibabaTokenPlanRateLimits(
  input: FetchAlibabaTokenPlanRateLimitsInput
): Promise<ProviderRateLimits> {
  const cookie = input.cookie?.trim().replace(/^cookie:\s*/i, '') ?? ''
  if (!cookie) {
    return makeAlibabaTokenPlanFailure(null, 'missing-credentials', 'unavailable')
  }

  const { region, signal } = input
  const config = REGION_CONFIGS[region]
  // Chromium session.fetch rejects cross-origin Referer paths, manual Origin headers, and manual redirects.
  const fetchImpl: typeof fetch =
    input.fetchImpl ??
    ((url, init) =>
      fetchWithNodeEnvProxy(String(url), init, withConfiguredProxyEnv(process.env) ?? process.env))

  const session = await fetchSessionToken({ cookie, region, config, signal, fetchImpl })
  if ('failure' in session) {
    return session.failure
  }

  const csrfToken = extractCsrfToken(cookie)
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/x-www-form-urlencoded',
    Cookie: cookie,
    Origin: config.origin,
    Referer: config.usageReferer,
    'User-Agent': BROWSER_USER_AGENT,
    'X-Requested-With': 'XMLHttpRequest'
  }
  if (csrfToken) {
    headers['x-xsrf-token'] = csrfToken
    headers['x-csrf-token'] = csrfToken
  }

  const formBody = new URLSearchParams({
    product: 'sfm_bailian',
    action: config.action,
    region: config.region,
    sec_token: session.secToken,
    params: JSON.stringify({
      Api: USAGE_API_NAME,
      Data: { cornerstoneParam: config.buildCornerstoneParam() },
      V: '1.0'
    })
  })

  const usageResult = await fetchWithTimeout(
    fetchImpl,
    config.usageUrl,
    {
      method: 'POST',
      headers,
      body: formBody.toString(),
      redirect: 'manual',
      credentials: 'omit'
    },
    signal
  )

  if (!usageResult.response) {
    return makeAlibabaTokenPlanFailure(
      usageResult.timedOut
        ? 'Alibaba Token Plan usage request timed out'
        : 'Alibaba Token Plan usage request failed',
      'network'
    )
  }
  if (!usageResult.response.ok) {
    return classifyNonOkResponse(usageResult.response)
  }

  let envelope: unknown
  try {
    envelope = await readFetchResponseJsonWithinLimit<unknown>(
      usageResult.response,
      MAX_RESPONSE_BYTES
    )
  } catch {
    return makeAlibabaTokenPlanFailure(
      'Alibaba Token Plan returned an invalid usage payload',
      'parse'
    )
  }

  return parseAlibabaTokenPlanEnvelope(envelope)
}
