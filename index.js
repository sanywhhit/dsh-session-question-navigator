/**
 * Host half: a `questionTurnTimes` session projection.
 *
 * The browser half can only date the turns inside the loaded Chat window; the
 * whole-log `turnOutline` projection carries `turn` and `seq` but no time, so
 * older turns could not be grouped by day. This unit folds the time of every
 * `turn/start` event into one compact `[{ turn, time }]` array and serves it as
 * a client-visible wire view, which lets the panel date every turn of the
 * session without paging history into the browser.
 *
 * The unit is a pure fold: events it does not care about return the same state
 * reference, so it costs nothing downstream. `wire.summary` is false because a
 * Session list row never renders it.
 */

/** Validate persisted fold state before it seeds a fold (the registry's `.parse` contract). */
const stateSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object' || !Array.isArray(value.turns)) {
      throw new Error('questionTurnTimes state must carry a turns array')
    }
    for (const entry of value.turns) {
      if (entry === null || typeof entry !== 'object'
        || !Number.isSafeInteger(entry.turn) || typeof entry.time !== 'number') {
        throw new Error('questionTurnTimes state carries an invalid entry')
      }
    }
    return value
  },
}

/** Validate the client view before it leaves the host. */
const viewSchema = {
  parse(value) {
    if (!Array.isArray(value)) throw new Error('questionTurnTimes view must be an array')
    for (const entry of value) {
      if (entry === null || typeof entry !== 'object'
        || !Number.isSafeInteger(entry.turn) || typeof entry.time !== 'number') {
        throw new Error('questionTurnTimes view carries an invalid entry')
      }
    }
    return value
  },
}

/** One `turn/start` time per started turn, in turn order. */
const definition = {
  key: 'questionTurnTimes',
  stateVersion: 1,
  stateSchema,
  init: () => ({ turns: [] }),
  apply: (state, event) => {
    if (event.type !== 'turn/start') return state
    const turn = event.data === undefined ? undefined : event.data.turn
    const time = event.time
    if (!Number.isSafeInteger(turn) || typeof time !== 'number') return state
    const last = state.turns.at(-1)
    // A retried boundary keeps the standing entry instead of reordering the list.
    if (last !== undefined && turn <= last.turn) return state
    return { turns: [...state.turns, { turn, time }] }
  },
  wire: {
    viewSchema,
    view: state => state.turns,
    summary: false,
  },
}

/**
 * Register the projection beside the projection registry.
 * @param ctx - host context.
 * @returns nothing; the registration is an effect on this plugin's fiber.
 */
export function apply(ctx) {
  ctx.inject(['sessionProjections'], (scope) => {
    // A refused registration leaves the browser half working from loaded turns only.
    scope.sessionProjections.register(definition).catch((error) => {
      scope.logger?.error?.('session-question-navigator: turn-time projection registration failed', error)
    })
  })
}

/** The projection unit, exported for its unit test. */
export const questionTurnTimesDefinition = definition