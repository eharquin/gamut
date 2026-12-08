import { hasGistFragment } from '../document/gistLink'
import { hasSceneFragment } from '../document/sceneLink'

/**
 * Whether a change of the address fragment opens or leaves a shared link
 * (#477): a scene link or a gist link, `edit=1` included, in the new fragment
 * or in the former one. The page chooses between a shared session and the
 * editor when it loads, so such a change reloads it. Any other fragment, such
 * as an anchor, changes nothing.
 */
export function changesSharedLink(oldHash: string, newHash: string): boolean {
  if (oldHash === newHash) return false
  return [oldHash, newHash].some((hash) => hasGistFragment(hash) || hasSceneFragment(hash))
}

/** Reloads the page on the address it now has: a module of its own, so tests can replace it. */
export function reloadPage(): void {
  window.location.reload()
}
