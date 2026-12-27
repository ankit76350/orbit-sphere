import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * One school's subscription (plans #27): GET /platform/schools/{schoolId}/subscription, kept by
 * school id. Opening the same school again within FRESH_FOR shows the kept answer and asks
 * nothing; only Refresh or Try again forces a call.
 *
 * Editing its terms (plans #14): PATCH /platform/schools/{schoolId}/subscriptions/current with
 * only the fields that changed plus a reason. The answer is the whole subscription again, so it
 * replaces the kept copy and nothing is read back.
 *
 * Changing its plan (plans #16): POST .../subscriptions/current/change-plan. The row is closed
 * and a new one opens on the new plan; the answer is the new subscription, so it replaces the
 * kept copy. Renewing it (plans #17): POST .../subscriptions/current/renew, nothing sent on a
 * fixed cycle, the next period's end on a custom one; the answer is again the new subscription.
 * Suspending it (plans #19): POST .../subscriptions/current/suspend with a reason; the school is
 * locked with it. Resuming it (plans #20): POST .../subscriptions/current/resume with a reason;
 * the school is unlocked with it. Cancelling it (plans #21): POST .../subscriptions/current/cancel
 * with a reason and, to stop access now, immediate. The answer is always the same subscription.
 * All the actions share one `act` slot: only one box is open at a time.
 *
 * A school with no subscription is a 404 SUBSCRIPTION_NOT_FOUND, kept as `errorCode` so the page
 * can say "no subscription yet" rather than show an error.
 */

const FRESH_FOR = 5 * 60 * 1000
const KEEP_AT_MOST = 20

const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR
const subscriptionUrl = (schoolId) => `/platform/schools/${encodeURIComponent(schoolId)}/subscription`

export const loadSubscription = createAsyncThunk(
  'platformSubscriptions/loadOne',
  async ({ schoolId }, { rejectWithValue }) => {
    try {
      return { schoolId, data: await api.get(subscriptionUrl(schoolId)) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ schoolId, force }, { getState }) => {
      const s = getState().subscriptions
      if (s.one.status === 'loading' && s.one.schoolId === schoolId) return false
      if (!force && isFresh(s.keptOne[schoolId])) return false
      return true
    },
  },
)

export const updateSubscription = createAsyncThunk('platformSubscriptions/update', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.patch(`${subscriptionUrl(schoolId)}s/current`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const changePlan = createAsyncThunk('platformSubscriptions/changePlan', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.post(`${subscriptionUrl(schoolId)}s/current/change-plan`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const renewSubscription = createAsyncThunk('platformSubscriptions/renew', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.post(`${subscriptionUrl(schoolId)}s/current/renew`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const suspendSubscription = createAsyncThunk('platformSubscriptions/suspend', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.post(`${subscriptionUrl(schoolId)}s/current/suspend`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const resumeSubscription = createAsyncThunk('platformSubscriptions/resume', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.post(`${subscriptionUrl(schoolId)}s/current/resume`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const cancelSubscription = createAsyncThunk('platformSubscriptions/cancel', async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await api.post(`${subscriptionUrl(schoolId)}s/current/cancel`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

const acts = [updateSubscription, changePlan, renewSubscription, suspendSubscription, resumeSubscription, cancelSubscription]
const isType = (phase) => (action) => acts.some((t) => t[phase].type === action.type)

// Which box a refusal belongs under, when the backend answers with a code rather than fieldErrors.
const FIELD_OF_CODE = {
  PERIOD_START_REQUIRED: 'currentPeriodStart', PERIOD_START_IN_PAST: 'currentPeriodStart',
  BILLING_PERIOD_END_REQUIRED: 'currentPeriodEnd', BILLING_PERIOD_END_NOT_ALLOWED: 'currentPeriodEnd',
  INVALID_BILLING_PERIOD: 'currentPeriodEnd', LIMIT_TOO_LOW: 'maxStudentsOverride', INVALID_VALUE: 'status',
  PLAN_NOT_FOUND: 'planCode', PLAN_NOT_SELLABLE: 'planCode', PLAN_UNCHANGED: 'planCode',
  PRICE_NEGATIVE: 'contractedPrice', PRICE_TOO_PRECISE: 'contractedPrice',
}

function firstMessagePerField(fieldErrors) {
  return Object.fromEntries(
    Object.entries(fieldErrors || {}).map(([field, messages]) => [field.split('.').pop(), [].concat(messages)[0]]),
  )
}

const idleAct = { busy: false, error: null, fieldErrors: {}, done: false }

const subscriptionsSlice = createSlice({
  name: 'platformSubscriptions',
  initialState: {
    one: { schoolId: null, status: 'idle', error: null, errorCode: null },
    keptOne: {},
    act: idleAct,
  },
  reducers: {
    resetAct(state) {
      state.act = idleAct
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadSubscription.pending, (state, action) => {
        state.one = { schoolId: action.meta.arg.schoolId, status: 'loading', error: null, errorCode: null }
      })
      .addCase(loadSubscription.fulfilled, (state, action) => {
        const { schoolId, data } = action.payload
        state.keptOne[schoolId] = { data, at: Date.now() }
        const ids = Object.keys(state.keptOne)
        if (ids.length > KEEP_AT_MOST) delete state.keptOne[ids[0]]
        if (state.one.schoolId === schoolId) state.one.status = 'ready'
      })
      .addCase(loadSubscription.rejected, (state, action) => {
        if (state.one.schoolId !== action.meta.arg.schoolId) return
        state.one.status = 'failed'
        state.one.errorCode = action.payload?.code ?? null
        state.one.error = action.payload?.message || action.error?.message || 'Could not load the subscription.'
      })

      .addMatcher(isType('pending'), (state) => {
        state.act = { ...idleAct, busy: true }
      })
      .addMatcher(isType('fulfilled'), (state, action) => {
        const { schoolId, data } = action.payload
        // The answer is the whole subscription (the new one, after a plan change), so it is the kept copy now.
        state.keptOne[schoolId] = { data, at: Date.now() }
        state.act = { ...idleAct, done: true }
      })
      .addMatcher(isType('rejected'), (state, action) => {
        const refusal = action.payload
        state.act.busy = false
        state.act.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        const field = FIELD_OF_CODE[refusal?.code]
        if (field) {
          state.act.fieldErrors[field] = refusal.message
        } else {
          state.act.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not save.')
        }
      })
  },
})

export const { resetAct } = subscriptionsSlice.actions

export const selectSubscriptionOne = (state) => state.subscriptions.one
export const selectSubscription = (schoolId) => (state) => state.subscriptions.keptOne[schoolId]?.data ?? null
export const selectSubscriptionAct = (state) => state.subscriptions.act

export default subscriptionsSlice.reducer
