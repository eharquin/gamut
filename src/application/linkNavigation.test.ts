import { describe, expect, it } from 'vitest'
import { changesSharedLink } from './linkNavigation'

describe('changesSharedLink (#477)', () => {
  it('reloads for a scene or gist link opened, changed, or left', () => {
    expect(changesSharedLink('', '#gist=abc')).toBe(true)
    expect(changesSharedLink('#gist=abc', '#gist=abc&edit=1')).toBe(true)
    expect(changesSharedLink('', '#scene=v1.x')).toBe(true)
    expect(changesSharedLink('#gist=abc', '')).toBe(true)
  })

  it('ignores other fragments and no change', () => {
    expect(changesSharedLink('', '#reference')).toBe(false)
    expect(changesSharedLink('#gist=abc', '#gist=abc')).toBe(false)
  })
})
