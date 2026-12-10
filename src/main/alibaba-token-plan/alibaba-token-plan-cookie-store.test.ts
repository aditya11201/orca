import { describe, expect, it } from 'vitest'
import { validateAlibabaTokenPlanCookieInput } from './alibaba-token-plan-cookie-store'

describe('validateAlibabaTokenPlanCookieInput', () => {
  it('trims a valid Cookie header value and accepts exactly 65,536 characters', () => {
    expect(validateAlibabaTokenPlanCookieInput(' \t session=fixture; csrf=fixture \n')).toBe(
      'session=fixture; csrf=fixture'
    )
    const largestCookie = `session=${'a'.repeat(65_528)}`
    expect(validateAlibabaTokenPlanCookieInput(` ${largestCookie} `)).toBe(largestCookie)
  })

  it.each(['', ' \t \n', null])('rejects a missing cookie (%j)', (value) => {
    expect(() => validateAlibabaTokenPlanCookieInput(value)).toThrow('Enter a Cookie header value')
  })

  it('rejects oversized cookies without echoing their contents', () => {
    const cookie = `session=never-show-this${'a'.repeat(65_536)}`
    expect(() => validateAlibabaTokenPlanCookieInput(cookie)).toThrow(/^Cookie is too long$/)
  })

  it('rejects pasted line breaks inside a header without echoing its contents', () => {
    expect(() =>
      validateAlibabaTokenPlanCookieInput('session=never-show-this\r\nother=secret')
    ).toThrow(/^Cookie must be a single header value$/)
  })
})
