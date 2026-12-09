// Set at build time by `define` in vite.config.ts (#532).
declare const __GAMUT_VERSION__: string
declare const __GAMUT_COMMIT__: string

/** The version of GAMUT, from package.json. */
export const GAMUT_VERSION: string = __GAMUT_VERSION__
/** The short commit the build was made from, or `unknown`. */
export const GAMUT_COMMIT: string = __GAMUT_COMMIT__
/** The repository of GAMUT, linked from the Settings menu (#534). */
export const GAMUT_REPOSITORY = 'https://github.com/eharquin/gamut'
