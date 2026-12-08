import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionRateLimit } from 'claude-code'

import type { Window } from '../types'

const THRESHOLD = 80
const TIME_ZONE = 'America/Indiana/Indianapolis'

const windows = atom({ plugin: 'usage-alert', key: 'windows' } as const, [])

const toWindows = (list: SessionRateLimit[]): Window[] =>
  list.map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt }))

const short = (w: Window, now: number) =>
  `${name(w.kind)} ${w.percentUsed}%` + (w.resetsAt ? ` · resets ${untilText(w.resetsAt, now)}` : '')

const isFable = (kind: string) => /fable/i.test(kind)

const name = (kind: string) =>
  isFable(kind) ? 'Fable' : kind === 'five_hour' ? '5-hour' : kind === 'seven_day' ? 'weekly' : kind.replace(/_/g, ' ')

// Fable's own limit first, whenever Claude Code reports one.
const ordered = (list: Window[]) =>
  [...list.filter(w => isFable(w.kind)), ...list.filter(w => !isFable(w.kind))]

const clockTime = (iso: string) => {
  const d = new Date(iso)
  try {
    return d.toLocaleString('en-US', {
      timeZone: TIME_ZONE, weekday: 'short', hour: 'numeric', minute: '2-digit',
    })
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  }
}

const untilText = (iso: string, now: number) => {
  const mins = Math.max(0, Math.round((Date.parse(iso) - now) / 60000))
  const days = Math.floor(mins / 1440)
  const hrs = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (days > 0) return `${days}d ${hrs}h`
  if (hrs > 0) return `${hrs}h ${m}m`
  return `${m}m`
}

const describe = (w: Window, now: number) => {
  const when = w.resetsAt
    ? `resets ${clockTime(w.resetsAt)} (in ${untilText(w.resetsAt, now)})`
    : 'reset time not reported'
  return `${w.percentUsed}% of your ${name(w.kind)} limit used — ${when}`
}

// A notice row in the conversation itself: the phone app shows conversation
// rows even where it draws nothing for mods. Claude never reads it.
const postNotice = ($: EngineInterface, text: string) =>
  $.session.append({ message: { type: 'system', content: [{ type: 'text', text }] } })

export const register: Register = on => {
  // Which screens asked for the line since the mod last loaded (for /usage-alert).
  const asked = new Set<string>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usage-alert',
      description: 'Show how much of your usage limits is used and when they reset',
    })
    const { rateLimits } = await $.session.usage()
    await update($, windows, () => toWindows(rateLimits))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const now = await $.clock.now()
    const all = toWindows(e.rateLimits)
    await update($, windows, () => all)
    const over = all.filter(w => w.percentUsed >= THRESHOLD)

    for (const w of over) {
      // One alert per window per reset period, across sessions.
      const key = `alerted:${w.kind}`
      const period = w.resetsAt ?? 'unknown'
      if ((await $.store.get(key)) === period) continue
      await $.store.set(key, period)
      const text = describe(w, now)
      $.ui.toast(text, { timeoutMs: 15000 })
      try {
        await postNotice($, '⚠ Usage alert: ' + text)
      } catch {
        // the toast and notification still go out
      }
      try {
        const sent = await $.ui.notify(text, { title: 'Claude usage at ' + THRESHOLD + '%', key })
        if (!sent.isSent) $.ui.toast(text, { place: 'bar', key })
      } catch {
        // the toast above already showed it
      }
    }
    return next(e)
  })

  on('command.run', { command: 'usage-alert' }, async ($, e) => {
    const now = await $.clock.now()
    if (e.args.trim() === 'test') {
      await postNotice($, '⚠ Usage alert (test): this is what the 80% warning looks like.')
      return { text: 'Posted a test notice to the conversation.' }
    }
    const { rateLimits } = await $.session.usage()
    const screens = (await $.session.surfaces()).join(', ') || 'none'
    const drawn = [...asked].join(', ') || 'none yet'
    const check = `\nScreens connected: ${screens}. Asked to draw the line: ${drawn}.`
    if (rateLimits.length === 0) {
      return { text: 'No usage limits reported yet (they appear after the first reply on a subscription plan).' + check }
    }
    const lines = rateLimits.map((r: SessionRateLimit) =>
      describe({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt }, now))
    return { text: lines.join('\n') + `\nYou get an alert at ${THRESHOLD}%.` + check }
  })

  // Always on: one thin line above the message box in Claude's orange,
  // with a warning mark once any limit is at 80%.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    asked.add(String(e.surface))
    if (e.props.hasSurvey) return next(e)
    const list = ordered(await read($, windows))
    const { Text } = $.ui.resolve(e)
    if (list.length === 0) {
      return <Text color="claude" wrap="truncate-end">Usage: after Claude's next reply</Text>
    }
    const now = await $.clock.now()
    const isHigh = list.some(w => w.percentUsed >= THRESHOLD)
    const line = (isHigh ? '⚠ ' : '') + list.map(w => short(w, now)).join('  │  ')
    return <Text color="claude" bold={isHigh} wrap="truncate-end">{line}</Text>
  })
}
