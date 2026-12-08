import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-alert',
  component: 'AbovePrompt',
  props: { hasSurvey: false },
} as const

test('at 85% it alerts once and shows the band with the reset', async ($, on) => {
  const toasts: string[] = []
  const notes: string[] = []
  const posted: string[] = []
  on('session.append', (_, e, next) => {
    posted.push(JSON.stringify(e.message.content))
    return next(e)
  })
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
  expect(posted.length).toBe(1)
  expect(posted[0]).toMatch(/⚠ Usage alert: 85% of your 5-hour limit/)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  const row = await ui.find({ type: 'Text', text: /5-hour/ })
  expect(row?.text).toBe('⚠ 5-hour 85% · resets 2h 10m  │  weekly 40% · resets 3d 6h')
  await ui.unmount()
})

test('a Fable-only limit, when reported, comes first', async ($, on) => {
  const store: Record<string, unknown> = {}
  on('store.get', (_, e) => ({ value: store[String(e.key)] }))
  on('store.set', (_, e) => { store[String(e.key)] = e.value; return { value: undefined } })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('clock.now', () => ({ value: Date.parse('2026-12-08T17:50:00Z') }))
  await $.session.measure({
    context: { window: 200000 },
    rateLimits: [
      { kind: 'seven_day', percentUsed: 3, resetsAt: '2026-12-13T15:00:00Z' },
      { kind: 'seven_day_fable', percentUsed: 5, resetsAt: '2026-12-13T15:00:00Z' },
    ],
    changed: ['rateLimits'],
  } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'mobile' } as never)
  const row = await ui.find({ type: 'Text', text: /Fable/ })
  expect(row?.text).toMatch(/^Fable 5% · resets 4d 21h  │  weekly 3%/)
  await ui.unmount()
})
