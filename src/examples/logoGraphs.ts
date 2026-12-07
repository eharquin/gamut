import logoDark from '../assets/logo/gamut-logo-dark.gamut.json?raw'
import logoLight from '../assets/logo/gamut-logo-light.gamut.json?raw'
import { readExamples, type LibraryExample } from '.'

/**
 * The logo is itself a GAMUT graph, one per theme (`docs/logo/`): a long
 * press on the header logo opens the one of the current theme, unbound from
 * the library like an example.
 */
export type LogoScheme = 'light' | 'dark'

/** The logo graph of a theme, or null when it cannot be read. */
export function logoExample(scheme: LogoScheme): LibraryExample | null {
  const source = scheme === 'dark' ? logoDark : logoLight
  return readExamples([{ id: `gamut-logo-${scheme}`, source }]).examples[0] ?? null
}
