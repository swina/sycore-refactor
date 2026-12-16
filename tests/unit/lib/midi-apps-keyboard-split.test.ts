import { describe, it, expect } from 'vitest'
import { isKeyboardSplitSourceKey, nextKeyboardSplitSourceKey, keyboardSplitName, keyboardSplitInstanceSuffix } from '@/lib/midi-apps'

describe('Keyboard Split instance keys', () => {
  it('recognises the base and the numbered instances', () => {
    expect(isKeyboardSplitSourceKey('KEYBOARD_SPLIT')).toBe(true)
    expect(isKeyboardSplitSourceKey('KEYBOARD_SPLIT:3')).toBe(true)
    expect(isKeyboardSplitSourceKey('NOTE_LATCH')).toBe(false)
    expect(keyboardSplitInstanceSuffix('KEYBOARD_SPLIT:3')).toBe('3')
  })
  it('the first node is the original, then :1, :2 … (gaps reused)', () => {
    expect(nextKeyboardSplitSourceKey([])).toBe('KEYBOARD_SPLIT')
    expect(nextKeyboardSplitSourceKey(['KEYBOARD_SPLIT'])).toBe('KEYBOARD_SPLIT:1')
    expect(nextKeyboardSplitSourceKey(['KEYBOARD_SPLIT', 'KEYBOARD_SPLIT:2'])).toBe('KEYBOARD_SPLIT:1')
  })
  it('names', () => {
    expect(keyboardSplitName('KEYBOARD_SPLIT')).toBe('Keyboard Split')
    expect(keyboardSplitName('KEYBOARD_SPLIT:2')).toBe('Keyboard Split 2')
  })
})
