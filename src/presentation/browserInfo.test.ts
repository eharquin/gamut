import { describe, expect, it } from 'vitest'
import { describeBrowser } from './browserInfo'

const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

describe('describeBrowser (#532)', () => {
  it('names a Chromium browser from its brands, Brave included, whose user agent is Chrome\'s', () => {
    expect(describeBrowser({
      userAgent: CHROME_UA,
      platform: 'Windows',
      brands: [{ brand: 'Brave', version: '158' }, { brand: 'Chromium', version: '158' }, { brand: 'Not/A)Brand', version: '24' }],
    })).toBe('Brave (Chromium 158) · Windows')
    expect(describeBrowser({
      userAgent: CHROME_UA,
      platform: 'Windows',
      brands: [{ brand: 'Brave', version: '158.0.8127.108' }, { brand: 'Chromium', version: '158.0.8127.108' }, { brand: 'Not/A)Brand', version: '24.0.0.0' }],
    })).toBe('Brave (Chromium 158) · Windows')
    expect(describeBrowser({
      userAgent: CHROME_UA,
      platform: 'Windows',
      brands: [{ brand: 'Microsoft Edge', version: '143' }, { brand: 'Chromium', version: '143' }, { brand: 'Not A(Brand', version: '24' }],
    })).toBe('Edge 143 · Windows')
    expect(describeBrowser({
      userAgent: CHROME_UA,
      platform: 'macOS',
      brands: [{ brand: 'Google Chrome', version: '143.0.7499.40' }, { brand: 'Chromium', version: '143.0.7499.40' }, { brand: 'Not_A Brand', version: '24.0.0.0' }],
    })).toBe('Chrome 143 · macOS')
  })

  it('reads the other browsers from their user agent', () => {
    expect(describeBrowser({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
    })).toBe('Safari 17.6 · macOS')
    expect(describeBrowser({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    })).toBe('Safari 18.2 · iOS')
    expect(describeBrowser({
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
    })).toBe('Firefox 146 · Linux')
    expect(describeBrowser({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.3650.66',
    })).toBe('Edge 143 · Windows')
    expect(describeBrowser({ userAgent: CHROME_UA })).toBe('Chrome 143 · Windows')
  })

  it('says Unknown when it recognises nothing', () => {
    expect(describeBrowser({ userAgent: 'curl/8.0' })).toBe('Unknown')
  })
})
