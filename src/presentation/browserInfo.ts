/** A brand of `navigator.userAgentData` (Chromium browsers). */
export type BrowserBrand = Readonly<{ brand: string; version: string }>

/** What a browser says of itself, as the page can read it. */
export type BrowserSignals = Readonly<{
  userAgent: string
  /** `navigator.userAgentData.brands`, or its `fullVersionList` when it answered. */
  brands?: readonly BrowserBrand[]
  /** `navigator.userAgentData.platform`. */
  platform?: string
}>

// The brands a Chromium browser lists besides its own name.
const GENERIC_BRANDS = /^(Chromium|Not.?A.?Brand|Google Chrome)$/i

function system(userAgent: string, platform?: string): string | null {
  if (platform) return platform
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'iOS'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Mac OS X|Macintosh/.test(userAgent)) return 'macOS'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/CrOS/.test(userAgent)) return 'ChromeOS'
  if (/Linux/.test(userAgent)) return 'Linux'
  return null
}

/** The version up to its minor part, `143.0.7499.40` → `143.0`, unless the minor part is 0. */
function shortVersion(version: string): string {
  const [major, minor] = version.split('.')
  return minor && minor !== '0' ? `${major}.${minor}` : major
}

function browser({ userAgent, brands }: BrowserSignals): string | null {
  // A Chromium browser names itself among its brands; Brave only there.
  if (brands && brands.length > 0) {
    const own = brands.find(({ brand }) => !GENERIC_BRANDS.test(brand))
      ?? brands.find(({ brand }) => /^Google Chrome$/i.test(brand))
    // Brave gives the page the version of Chromium only, not its own.
    const chromium = brands.find(({ brand }) => brand === 'Chromium')
    if (own?.brand === 'Brave') return chromium ? `Brave (Chromium ${shortVersion(chromium.version)})` : 'Brave'
    if (own) return `${own.brand.replace(/^Microsoft /, '').replace(/^Google /, '')} ${shortVersion(own.version)}`
  }
  const match = (pattern: RegExp) => userAgent.match(pattern)?.[1]
  const edge = match(/Edg(?:e|A|iOS)?\/([\d.]+)/)
  if (edge) return `Edge ${shortVersion(edge)}`
  const opera = match(/OPR\/([\d.]+)/)
  if (opera) return `Opera ${shortVersion(opera)}`
  const firefox = match(/(?:Firefox|FxiOS)\/([\d.]+)/)
  if (firefox) return `Firefox ${shortVersion(firefox)}`
  const chrome = match(/(?:Chrome|CriOS)\/([\d.]+)/)
  if (chrome) return `Chrome ${shortVersion(chrome)}`
  const safari = /Safari\//.test(userAgent) ? match(/Version\/([\d.]+)/) : undefined
  if (safari) return `Safari ${shortVersion(safari)}`
  return null
}

/** The browser, its version and its system, as `Brave 143 · Windows`; `Unknown` when nothing is recognised. */
export function describeBrowser(signals: BrowserSignals): string {
  const parts = [browser(signals), system(signals.userAgent, signals.platform)].filter((part): part is string => !!part)
  return parts.length > 0 ? parts.join(' · ') : 'Unknown'
}

type UserAgentData = Readonly<{
  brands?: readonly BrowserBrand[]
  platform?: string
  getHighEntropyValues?(hints: readonly string[]): Promise<Readonly<{ fullVersionList?: readonly BrowserBrand[] }>>
}>

/** What this browser says of itself now, then with the full versions of its brands when it answers. */
export function browserSignals(): Readonly<{ now: BrowserSignals; full: Promise<BrowserSignals | null> }> {
  const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData
  const now: BrowserSignals = { userAgent: navigator.userAgent, brands: data?.brands, platform: data?.platform }
  const full = data?.getHighEntropyValues
    ? data.getHighEntropyValues(['fullVersionList'])
      .then(({ fullVersionList }) => fullVersionList?.length ? { ...now, brands: fullVersionList } : null, () => null)
    : Promise.resolve(null)
  return { now, full }
}
