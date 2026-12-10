import { afterEach, describe, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../../../network/http-client'
import * as nodeEnvProxyFetch from '../../../network/node-env-proxy-fetch'
import { fetchAlibabaTokenPlanRateLimits } from './alibaba-token-plan-fetcher'

const FIXED_NOW_MS = Date.parse('2026-12-10T12:00:00Z')

describe('fetchAlibabaTokenPlanRateLimits', () => {
  afterEach(() => {
    setMainHttpClient(null)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('returns unavailable with missing-credentials when cookie is null or blank', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const empty = await fetchAlibabaTokenPlanRateLimits({
      cookie: '   ',
      region: 'intl',
      fetchImpl
    })
    expect(empty.status).toBe('unavailable')
    expect(empty.usageMetadata?.failureKind).toBe('missing-credentials')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('fetches intl 2-step quota and unwraps Data string -> DataV2.data -> data into monthly-only limits with credits', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW_MS)

    const requests: { url: string; init?: RequestInit }[] = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      requests.push({ url, init })
      if (requests.length === 1) {
        return new Response(
          JSON.stringify({
            data: {
              secToken: 'sec-intl-token-fixture',
              accountId: 'acct-123'
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      }
      const nestedDataString = JSON.stringify({
        DataV2: {
          data: {
            data: {
              per1MonthPercentage: 62.5,
              per1MonthResetTime: 1798200000000,
              per1MonthUsedCredits: 625,
              per1MonthTotalCredits: 1000
            }
          }
        }
      })
      return new Response(
        JSON.stringify({
          successResponse: true,
          data: {
            success: true,
            Data: nestedDataString
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    }

    const result = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=cookie-secret-val; login_aliyunid_csrf=csrf-secret-val',
      region: 'intl',
      fetchImpl
    })

    expect(requests).toHaveLength(2)
    expect(requests[0].url).toBe('https://home.qwencloud.com/tool/user/info.json')
    expect(requests[0].init?.method).toBe('GET')
    expect(requests[0].init?.redirect).toBe('manual')

    expect(requests[1].url).toBe(
      'https://cs-data.qwencloud.com/data/api.json?product=sfm_bailian&action=IntlBroadScopeAspnGateway&api=zeldaHttp.apikeyMgr.%2Ftokenplan%2Fpersonal%2Fapi%2Fv2%2Fusage'
    )
    expect(requests[1].init?.method).toBe('POST')
    expect(requests[1].init?.redirect).toBe('manual')
    const step2Headers = new Headers(requests[1].init?.headers)
    expect(step2Headers.get('referer')).toBe(
      'https://home.qwencloud.com/analytics/token-plan/individual?region=ap-southeast-1'
    )
    expect(step2Headers.get('x-xsrf-token')).toBe('csrf-secret-val')
    expect(step2Headers.get('x-csrf-token')).toBe('csrf-secret-val')
    const bodyParams = new URLSearchParams(String(requests[1].init?.body ?? ''))
    expect(bodyParams.get('product')).toBe('sfm_bailian')
    expect(bodyParams.get('action')).toBe('IntlBroadScopeAspnGateway')
    expect(bodyParams.get('region')).toBe('ap-southeast-1')
    expect(bodyParams.get('sec_token')).toBe('sec-intl-token-fixture')
    const parsedParams = JSON.parse(bodyParams.get('params') ?? '{}')
    expect(parsedParams.Api).toBe('zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/usage')
    expect(parsedParams.V).toBe('1.0')
    expect(parsedParams.Data?.cornerstoneParam).toEqual({
      domain: 'home.qwencloud.com',
      consoleSite: 'QWENCLOUD',
      console: 'ONE_CONSOLE',
      xsp_lang: 'en-US',
      protocol: 'V2',
      productCode: 'p_efm'
    })

    expect(result).toEqual({
      provider: 'alibaba-token-plan',
      session: null,
      weekly: null,
      monthly: {
        usedPercent: 62.5,
        windowMinutes: 43200,
        resetsAt: 1798200000000,
        resetDescription: null
      },
      monthlyCredits: {
        used: 625,
        total: 1000
      },
      updatedAt: FIXED_NOW_MS,
      error: null,
      status: 'ok',
      usageMetadata: {
        source: 'web',
        lastSuccessfulSource: 'web',
        credentialSource: 'session-cookie'
      }
    })
  })

  it('fetches cn 2-step quota via HTML SEC_TOKEN regex, feTraceId, fraction scaling, and second-timestamp conversion', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW_MS)

    const requests: { url: string; init?: RequestInit }[] = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      requests.push({ url, init })
      if (requests.length === 1) {
        return new Response(
          '<html><script>window.__CONF__ = { SEC_TOKEN: "sec-cn-token-fixture" };</script></html>',
          { status: 200, headers: { 'content-type': 'text/html' } }
        )
      }
      return new Response(
        JSON.stringify({
          successResponse: true,
          data: {
            success: true,
            DataV2: {
              data: {
                per5HourPercentage: 0.25,
                per5HourResetTime: 1797000000,
                per1WeekPercentage: 112,
                per1WeekResetTime: 1797600000,
                per1MonthPercentage: 0.552,
                per1MonthResetTime: 1798000000000
              }
            }
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    }

    const result = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'session=cn-cookie; csrf=cn-csrf-val',
      region: 'cn',
      fetchImpl
    })

    expect(requests[0].url).toBe('https://bailian.console.aliyun.com/cn-beijing?tab=plan')
    expect(requests[1].url).toBe(
      'https://bailian-cs.console.aliyun.com/data/api.json?action=BroadScopeAspnGateway&product=sfm_bailian&api=zeldaHttp.apikeyMgr.%2Ftokenplan%2Fpersonal%2Fapi%2Fv2%2Fusage'
    )
    const step2Headers = new Headers(requests[1].init?.headers)
    expect(step2Headers.get('x-xsrf-token')).toBe('cn-csrf-val')
    expect(step2Headers.get('x-csrf-token')).toBe('cn-csrf-val')
    const bodyParams = new URLSearchParams(String(requests[1].init?.body ?? ''))
    expect(bodyParams.get('action')).toBe('BroadScopeAspnGateway')
    expect(bodyParams.get('region')).toBe('cn-beijing')
    expect(bodyParams.get('sec_token')).toBe('sec-cn-token-fixture')
    const parsedParams = JSON.parse(bodyParams.get('params') ?? '{}')
    expect(typeof parsedParams.Data?.cornerstoneParam?.feTraceId).toBe('string')
    expect(parsedParams.Data.cornerstoneParam.feTraceId.length).toBeGreaterThan(0)

    expect(result.status).toBe('ok')
    expect(result.session).toEqual({
      usedPercent: 25,
      windowMinutes: 300,
      resetsAt: 1797000000000,
      resetDescription: null
    })
    expect(result.weekly).toEqual({
      usedPercent: 100,
      windowMinutes: 10080,
      resetsAt: 1797600000000,
      resetDescription: null
    })
    expect(result.monthly).toEqual({
      usedPercent: 55.2,
      windowMinutes: 43200,
      resetsAt: 1798000000000,
      resetDescription: null
    })
    expect(result.monthlyCredits).toBeNull()
  })

  it('returns usage-unavailable when a valid gateway envelope has zero usable windows', async () => {
    const fetchImpl: typeof fetch = async (input) => {
      if (String(input).includes('/tool/user/info.json')) {
        return new Response(JSON.stringify({ data: { secToken: 'sec-ok' } }), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          successResponse: true,
          data: { success: true, data: {} }
        }),
        { status: 200 }
      )
    }

    const result = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=valid',
      region: 'intl',
      fetchImpl
    })

    expect(result.status).toBe('error')
    expect(result.usageMetadata?.failureKind).toBe('usage-unavailable')
  })

  it('classifies 302, 401, 403, and missing secToken as stale-token; 429 as rate-limited; 500 as server', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW_MS)

    const cases: {
      response: Response
      expectedFailure: 'stale-token' | 'rate-limited' | 'server'
      expectedRetryAtMs?: number
    }[] = [
      {
        response: new Response(null, {
          status: 302,
          headers: { location: 'https://login.example' }
        }),
        expectedFailure: 'stale-token'
      },
      { response: new Response('unauthorized', { status: 401 }), expectedFailure: 'stale-token' },
      { response: new Response('forbidden', { status: 403 }), expectedFailure: 'stale-token' },
      {
        response: new Response(JSON.stringify({ data: {} }), { status: 200 }),
        expectedFailure: 'stale-token'
      },
      {
        response: new Response('slow down', { status: 429, headers: { 'retry-after': '90' } }),
        expectedFailure: 'rate-limited',
        expectedRetryAtMs: FIXED_NOW_MS + 90_000
      },
      { response: new Response('boom', { status: 500 }), expectedFailure: 'server' }
    ]

    for (const testCase of cases) {
      const result = await fetchAlibabaTokenPlanRateLimits({
        cookie: 'sid=abc',
        region: 'intl',
        fetchImpl: async () => testCase.response
      })
      expect(result.status).toBe('error')
      expect(result.usageMetadata?.failureKind).toBe(testCase.expectedFailure)
      if (testCase.expectedRetryAtMs !== undefined) {
        expect(result.usageMetadata?.retryAtMs).toBe(testCase.expectedRetryAtMs)
      }
    }
  })

  it('returns parse on >1 MB body or malformed JSON, and network on 15s timeout abort', async () => {
    const oversizedBody = 'x'.repeat(1_048_577)
    const oversized = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=abc',
      region: 'cn',
      fetchImpl: async () => new Response(oversizedBody, { status: 200 })
    })
    expect(oversized.status).toBe('error')
    expect(oversized.usageMetadata?.failureKind).toBe('parse')

    const malformed = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=abc',
      region: 'intl',
      fetchImpl: async () => new Response('{not-valid-json', { status: 200 })
    })
    expect(malformed.status).toBe('error')
    expect(malformed.usageMetadata?.failureKind).toBe('parse')

    vi.useFakeTimers()
    const timedOutPromise = fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=abc',
      region: 'intl',
      fetchImpl: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'))
          })
        })
    })
    await vi.advanceTimersByTimeAsync(15_000)
    const timedOut = await timedOutPromise
    expect(timedOut.status).toBe('error')
    expect(timedOut.usageMetadata?.failureKind).toBe('network')
  })

  it('redacts raw Cookie, secToken, and CSRF token substrings from error messages', async () => {
    const rawCookie = 'sid=SECRET_COOKIE_999; login_aliyunid_csrf=SECRET_CSRF_888'
    const rawSecToken = 'SECRET_SECTOKEN_777'

    let step = 0
    const result = await fetchAlibabaTokenPlanRateLimits({
      cookie: rawCookie,
      region: 'intl',
      fetchImpl: async () => {
        step += 1
        if (step === 1) {
          return new Response(JSON.stringify({ data: { secToken: rawSecToken } }), { status: 200 })
        }
        throw new Error(
          `Request failed for ${rawCookie} with sec=${rawSecToken} csrf=SECRET_CSRF_888`
        )
      }
    })

    expect(result.status).toBe('error')
    expect(result.usageMetadata?.failureKind).toBe('network')
    expect(result.error).not.toContain('SECRET_COOKIE_999')
    expect(result.error).not.toContain('SECRET_CSRF_888')
    expect(result.error).not.toContain('SECRET_SECTOKEN_777')
    expect(result.error).not.toContain(rawCookie)
  })

  it('uses Node proxy-aware fetch by default instead of Chromium session fetch', async () => {
    setMainHttpClient({
      fetch: async () => {
        throw new Error('net::ERR_BLOCKED_BY_CLIENT')
      },
      proxySession: () => null
    })

    let step = 0
    vi.spyOn(nodeEnvProxyFetch, 'fetchWithNodeEnvProxy').mockImplementation(async () => {
      step += 1
      if (step === 1) {
        return new Response(JSON.stringify({ data: { secToken: 'sec_node_1' } }), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          successResponse: true,
          data: {
            success: true,
            per1MonthPercentage: 25,
            per1MonthResetTime: 1798732800000
          }
        }),
        { status: 200 }
      )
    })

    const result = await fetchAlibabaTokenPlanRateLimits({
      cookie: 'sid=ok',
      region: 'intl'
    })

    expect(result.status).toBe('ok')
    expect(result.monthly?.usedPercent).toBe(25)
  })

  it('classifies HTTP 200 gateway login-required error codes as stale-token', async () => {
    const loginEnvelopes: unknown[] = [
      {
        code: '200',
        successResponse: true,
        data: {
          success: false,
          httpStatus: 200,
          errorCode: 'BailianGateway.Login.NotLogined',
          errorMsg: 'BailianGateway.Login.NotLogined'
        }
      },
      {
        code: 'ConsoleNeedLogin',
        message: 'You need to log in.',
        successResponse: false
      },
      {
        code: '200',
        successResponse: true,
        data: {
          success: false,
          errorCode: 'NO_LOGIN'
        }
      }
    ]

    for (const envelope of loginEnvelopes) {
      let step = 0
      const result = await fetchAlibabaTokenPlanRateLimits({
        cookie: 'sid=partial',
        region: 'intl',
        fetchImpl: async () => {
          step += 1
          if (step === 1) {
            return new Response(JSON.stringify({ data: { secToken: 'sec_login_1' } }), {
              status: 200
            })
          }
          return new Response(JSON.stringify(envelope), { status: 200 })
        }
      })

      expect(result.status).toBe('error')
      expect(result.usageMetadata?.failureKind).toBe('stale-token')
      expect(result.error).toBe(
        'Alibaba Token Plan session expired. Replace the cookie in Settings.'
      )
    }
  })
})
