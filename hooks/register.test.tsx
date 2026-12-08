import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-alert',
  component: 'AbovePrompt',
  props: { hasSurvey: false },
} as const

test('at 85% it alerts once and shows the band with the reset', async ($, on) => {
  const toasts: string[] = []
  const notes: string[] = []
  on('ui.toast', (_, e) => { toasts.push(String(e.text)); return { value: undefined } })
  on('ui.notify', (_, e) => { notes.push(String(e.text)); return { value: { isSent: true, channel: 'client' } } })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const store: Record<string, unknown> = {}
  on('store.get', (_, e) => ({ value: store[String(e.key)] }))
  on('store.set', (_, e) => { store[String(e.key)] = e.value; return { value: undefined } })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('clock.now', () => ({ value: Date.parse('2026-12-08T17:50:00Z') }))

  const reading = {
    context: { window: 200000 },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 85, resetsAt: '2026-12-08T20:00:00Z' },
      { kind: 'seven_day', percentUsed: 40, resetsAt: '2026-12-12T00:00:00Z' },
    ],
    changed: ['rateLimits'],
  }
  await $.session.measure(reading as never)
  await $.session.measure(reading as never)

  expect(notes.length).toBe(1)
  expect(notes[0]).toMatch(/85% of your 5-hour limit used — resets .* \(in /)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  const row = await ui.find({ type: 'Text', text: /5-hour/ })
  expect(row?.text).toMatch(/5-hour 85% \(resets in 2h 10m\) · weekly 40%/)
  await ui.unmount()
})
