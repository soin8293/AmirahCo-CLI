import { expect, test } from 'bun:test'
import { InputEvent } from '../ink/events/input-event.js'
import { INITIAL_STATE, parseMultipleKeypresses } from '../ink/parse-keypress.js'
import { getPlatform } from '../utils/platform.js'
import { DEFAULT_BINDINGS } from './defaultBindings.js'
import { parseBindings } from './parser.js'
import { getBindingDisplayText, resolveKey } from './resolver.js'

const bindings = parseBindings(DEFAULT_BINDINGS)

function resolveInput(sequence: string) {
  const [inputs] = parseMultipleKeypresses(INITIAL_STATE, sequence)
  const keypress = inputs[0]
  if (!keypress || keypress.kind !== 'key') throw new Error('Expected keypress')
  const event = new InputEvent(keypress)
  return resolveKey(event.input, event.key, ['Chat'], bindings)
}

test('terminal Shift+Tab reaches the native mode action', () => {
  expect(resolveInput('\x1b[Z')).toEqual({ type: 'match', action: 'chat:cycleMode' })
  expect(getBindingDisplayText('chat:cycleMode', 'Chat', bindings)).toBe('shift+tab')
})

test('Windows retains Alt+M as an additional mode shortcut', () => {
  if (getPlatform() !== 'windows') return
  expect(resolveInput('\x1bm')).toEqual({ type: 'match', action: 'chat:cycleMode' })
})

test('a user can still explicitly unbind Shift+Tab', () => {
  const overrides = parseBindings([...DEFAULT_BINDINGS, {
    context: 'Chat', bindings: { 'shift+tab': null },
  }])
  const [inputs] = parseMultipleKeypresses(INITIAL_STATE, '\x1b[Z')
  const keypress = inputs[0]
  if (!keypress || keypress.kind !== 'key') throw new Error('Expected keypress')
  const event = new InputEvent(keypress)
  expect(resolveKey(event.input, event.key, ['Chat'], overrides)).toEqual({ type: 'unbound' })
})
