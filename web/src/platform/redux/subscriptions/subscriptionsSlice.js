import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * One school's subscription (plans #27): GET /platform/schools/{schoolId}/subscription, kept by
 * school id. Opening the same school again within FRESH_FOR shows the kept answer and asks
 * nothing; only Refresh or Try again forces a call.
 *
 * Every subscription the school has ever had (plans #28): GET /platform/schools/{schoolId}/subscriptions,
 * filtered, sorted and paged in the database, kept by school and the exact query. The trail of
 * the school's subscriptions (plans #29): GET .../subscriptions/{no}/history, `no` being `all` for
 * every subscription in one trail, `current`, or a subscription id from #28, kept the same way.
 *
 * Every school's subscription in one list (plans #30): GET /platform/subscriptions, no school in
 * the URL, each row naming its own school. Filtered, sorted and paged in the database, kept by
 * the exact query. The All School Subscriptions tab of the Plans page.
 *
 * The actions, all answering the whole subscription as #27 does, so the kept copy is replaced and
 * nothing is read back; each also forgets every kept list and trail, since both just grew a row:
 *   edit the terms   (plans #14)  PATCH .../subscriptions/current             only what changed, plus a reason
 *   change the plan  (plans #16)  POST  .../subscriptions/current/change-plan closes the row, opens one on the new plan
 *   renew            (plans #17)  POST  .../subscriptions/current/renew       next period, same terms; custom cycle sends the end
 *   suspend          (plans #19)  POST  .../subscriptions/current/suspend     a reason; the school is locked with it
 *   resume           (plans #20)  POST  .../subscriptions/current/resume      a reason; the school is unlocked with it
 *   cancel           (plans #21)  POST  .../subscriptions/current/cancel      a reason, and immediate to stop access now
 * All of them share one `act` slot: only one box is open at a time.
 *
 * A school with no subscription is a 404 SUBSCRIPTION_NOT_FOUND, kept as `errorCode` so the page
 * can say "no subscription yet" rather than show an error.
 */

const FRESH_FOR = 5 * 60 * 1000
const KEEP_AT_MOST = 20

const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR
const subscriptionUrl = (schoolId) => `/platform/schools/${encodeURIComponent(schoolId)}/subscription`

// Trim the kept map to the newest KEEP_AT_MOST answers.
function trim(map) {
  const keys = Object.keys(map)
  if (keys.length > KEEP_AT_MOST) delete map[keys[0]]
}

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

// ---- every subscription the school has had (#28) ----

export const defaultListFilters = { status: '', billingCycle: '', current: '', sort: 'currentPeriodStart,desc', page: 0, size: 20 }

function listQuery(filters) {
  const q = new URLSearchParams()
  if (filters.status) q.set('status', filters.status)
  if (filters.billingCycle) q.set('billingCycle', filters.billingCycle)
  if (filters.current) q.set('current', filters.current)
  if (filters.sort) q.set('sort', filters.sort)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}
const listKey = (schoolId, filters) => `${schoolId}?${listQuery(filters)}`

export const loadSubscriptions = createAsyncThunk(
  'platformSubscriptions/loadList',
  async ({ schoolId }, { getState, rejectWithValue }) => {
    const filters = getState().subscriptions.list.filters
    try {
      return { key: listKey(schoolId, filters), data: await api.get(`${subscriptionUrl(schoolId)}s?${listQuery(filters)}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ schoolId, force }, { getState }) => {
      const s = getState().subscriptions.list
      const key = listKey(schoolId, s.filters)
      if (s.status === 'loading' && s.loadingKey === key) return false
      if (!force && isFresh(getState().subscriptions.keptList[key])) return false
      return true
    },
  },
)

// ---- every school's subscription in one list (#30) ----

// Opens on one row per school, the period each is on now: that is what a "who is on what" screen
// is for. "Current and past" shows every period, so a school on its fourth plan shows four rows.
export const defaultPlatformFilters = { status: '', billingCycle: '', planCode: '', autoRenew: '', current: 'true', sort: 'currentPeriodEnd,asc', page: 0, size: 20 }

function platformQuery(filters) {
  const q = new URLSearchParams()
  if (filters.status) q.set('status', filters.status)
  if (filters.billingCycle) q.set('billingCycle', filters.billingCycle)
  if (filters.planCode) q.set('planCode', filters.planCode)
  if (filters.autoRenew) q.set('autoRenew', filters.autoRenew)
  if (filters.current) q.set('current', filters.current)
  if (filters.sort) q.set('sort', filters.sort)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}

export const loadPlatformSubscriptions = createAsyncThunk(
  'platformSubscriptions/loadPlatform',
  async (_, { getState, rejectWithValue }) => {
    const key = platformQuery(getState().subscriptions.platform.filters)
    try {
      return { key, data: await api.get(`/platform/subscriptions?${key}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().subscriptions.platform
      const key = platformQuery(s.filters)
      if (s.status === 'loading' && s.loadingKey === key) return false
      if (!arg?.force && isFresh(getState().subscriptions.keptPlatform[key])) return false
      return true
    },
  },
)

// ---- the trail of one subscription (#29) ----

export const defaultHistoryFilters = { no: 'all', eventType: '', reason: '', sort: 'effectiveAt,desc', page: 0, size: 20 }

function historyQuery(filters) {
  const q = new URLSearchParams()
  if (filters.eventType) q.set('eventType', filters.eventType)
  if (filters.reason.trim()) q.set('reason', filters.reason.trim())
  if (filters.sort) q.set('sort', filters.sort)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}
const historyKey = (schoolId, filters) => `${schoolId}/${filters.no}?${historyQuery(filters)}`

export const loadHistory = createAsyncThunk(
  'platformSubscriptions/loadHistory',
  async ({ schoolId }, { getState, rejectWithValue }) => {
    const filters = getState().subscriptions.history.filters
    try {
      const url = `${subscriptionUrl(schoolId)}s/${encodeURIComponent(filters.no)}/history?${historyQuery(filters)}`
      return { key: historyKey(schoolId, filters), data: await api.get(url) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ schoolId, force }, { getState }) => {
      const s = getState().subscriptions.history
      const key = historyKey(schoolId, s.filters)
      if (s.status === 'loading' && s.loadingKey === key) return false
      if (!force && isFresh(getState().subscriptions.keptHistory[key])) return false
      return true
    },
  },
)

// ---- the actions ----

const action = (name, call) => createAsyncThunk(`platformSubscriptions/${name}`, async ({ schoolId, body }, { rejectWithValue }) => {
  try {
    return { schoolId, data: await call(subscriptionUrl(schoolId), body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const updateSubscription = action('update', (url, body) => api.patch(`${url}s/current`, body))
export const changePlan = action('changePlan', (url, body) => api.post(`${url}s/current/change-plan`, body))
export const renewSubscription = action('renew', (url, body) => api.post(`${url}s/current/renew`, body))
export const suspendSubscription = action('suspend', (url, body) => api.post(`${url}s/current/suspend`, body))
export const resumeSubscription = action('resume', (url, body) => api.post(`${url}s/current/resume`, body))
export const cancelSubscription = action('cancel', (url, body) => api.post(`${url}s/current/cancel`, body))

const acts = [updateSubscription, changePlan, renewSubscription, suspendSubscription, resumeSubscription, cancelSubscription]
const isType = (phase) => (a) => acts.some((t) => t[phase].type === a.type)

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
const idleList = { schoolId: null, filters: defaultListFilters, status: 'idle', error: null, loadingKey: null, latest: null }
const idleHistory = { schoolId: null, filters: defaultHistoryFilters, status: 'idle', error: null, errorCode: null, loadingKey: null, latest: null }
const idlePlatform = { filters: defaultPlatformFilters, status: 'idle', error: null, loadingKey: null, latest: null }

const subscriptionsSlice = createSlice({
  name: 'platformSubscriptions',
  initialState: {
    one: { schoolId: null, status: 'idle', error: null, errorCode: null },
    keptOne: {},
    list: idleList, keptList: {},
    history: idleHistory, keptHistory: {},
    platform: idlePlatform, keptPlatform: {},
    act: idleAct,
  },
  reducers: {
    resetAct(state) {
      state.act = idleAct
    },
    /** Opening the list for a school: another school's filters and page do not carry over. */
    beginList(state, action) {
      if (state.list.schoolId !== action.payload) state.list = { ...idleList, schoolId: action.payload }
    },
    /** Any change other than turning the page starts again from the first page. */
    setListFilters(state, action) {
      const next = { ...state.list.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.list.filters = next
    },
    beginHistory(state, action) {
      if (state.history.schoolId !== action.payload) state.history = { ...idleHistory, schoolId: action.payload }
    },
    setHistoryFilters(state, action) {
      const next = { ...state.history.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.history.filters = next
    },
    setPlatformFilters(state, action) {
      const next = { ...state.platform.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.platform.filters = next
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
        trim(state.keptOne)
        if (state.one.schoolId === schoolId) state.one.status = 'ready'
      })
      .addCase(loadSubscription.rejected, (state, action) => {
        if (state.one.schoolId !== action.meta.arg.schoolId) return
        state.one.status = 'failed'
        state.one.errorCode = action.payload?.code ?? null
        state.one.error = action.payload?.message || action.error?.message || 'Could not load the subscription.'
      })

      .addCase(loadSubscriptions.pending, (state, action) => {
        state.list.schoolId = action.meta.arg.schoolId
        state.list.status = 'loading'
        state.list.error = null
        state.list.loadingKey = listKey(action.meta.arg.schoolId, state.list.filters)
        state.list.latest = action.meta.requestId
      })
      .addCase(loadSubscriptions.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.keptList[key] = { data, at: Date.now() }
        trim(state.keptList)
        // Only the newest request may settle the status: a slow old one must not overwrite it.
        if (action.meta.requestId !== state.list.latest) return
        state.list.status = 'ready'
        state.list.loadingKey = null
      })
      .addCase(loadSubscriptions.rejected, (state, action) => {
        if (action.meta.requestId !== state.list.latest) return
        state.list.status = 'failed'
        state.list.loadingKey = null
        state.list.error = action.payload?.message || action.error?.message || 'Could not load the subscriptions.'
      })

      .addCase(loadHistory.pending, (state, action) => {
        state.history.schoolId = action.meta.arg.schoolId
        state.history.status = 'loading'
        state.history.error = null
        state.history.errorCode = null
        state.history.loadingKey = historyKey(action.meta.arg.schoolId, state.history.filters)
        state.history.latest = action.meta.requestId
      })
      .addCase(loadHistory.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.keptHistory[key] = { data, at: Date.now() }
        trim(state.keptHistory)
        if (action.meta.requestId !== state.history.latest) return
        state.history.status = 'ready'
        state.history.loadingKey = null
      })
      .addCase(loadHistory.rejected, (state, action) => {
        if (action.meta.requestId !== state.history.latest) return
        state.history.status = 'failed'
        state.history.loadingKey = null
        state.history.errorCode = action.payload?.code ?? null
        state.history.error = action.payload?.message || action.error?.message || 'Could not load the history.'
      })

      .addCase(loadPlatformSubscriptions.pending, (state, action) => {
        state.platform.status = 'loading'
        state.platform.error = null
        state.platform.loadingKey = platformQuery(state.platform.filters)
        state.platform.latest = action.meta.requestId
      })
      .addCase(loadPlatformSubscriptions.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.keptPlatform[key] = { data, at: Date.now() }
        trim(state.keptPlatform)
        if (action.meta.requestId !== state.platform.latest) return
        state.platform.status = 'ready'
        state.platform.loadingKey = null
      })
      .addCase(loadPlatformSubscriptions.rejected, (state, action) => {
        if (action.meta.requestId !== state.platform.latest) return
        state.platform.status = 'failed'
        state.platform.loadingKey = null
        state.platform.error = action.payload?.message || action.error?.message || 'Could not load the subscriptions.'
      })

      .addMatcher(isType('pending'), (state) => {
        state.act = { ...idleAct, busy: true }
      })
      .addMatcher(isType('fulfilled'), (state, action) => {
        const { schoolId, data } = action.payload
        // The answer is the whole subscription (the new one, after a plan change or a renewal), so
        // it is the kept copy now. The list and the trail both just grew a row, so they are forgotten.
        state.keptOne[schoolId] = { data, at: Date.now() }
        state.keptList = {}
        state.keptHistory = {}
        state.keptPlatform = {}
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

export const { resetAct, beginList, setListFilters, beginHistory, setHistoryFilters, setPlatformFilters } = subscriptionsSlice.actions

export const selectSubscriptionOne = (state) => state.subscriptions.one
export const selectSubscription = (schoolId) => (state) => state.subscriptions.keptOne[schoolId]?.data ?? null
export const selectSubscriptionAct = (state) => state.subscriptions.act

export const selectSubscriptionList = (state) => state.subscriptions.list
/** The kept page for this school and the current filters, fresh or not: the last answer stays on screen while a new one loads. */
export const selectSubscriptionsPage = (schoolId) => (state) =>
  state.subscriptions.keptList[listKey(schoolId, state.subscriptions.list.filters)]?.data ?? null
/** Every subscription of this school seen on any kept page, newest period first: a menu that costs no call. */
export const selectSubscriptionsSeen = (schoolId) => (state) => {
  const seen = new Map()
  for (const [key, { data }] of Object.entries(state.subscriptions.keptList)) {
    if (!key.startsWith(`${schoolId}?`)) continue
    for (const r of data.content) seen.set(r.subscriptionId, r)
  }
  return [...seen.values()].sort((a, b) => (b.currentPeriodStart ?? '').localeCompare(a.currentPeriodStart ?? ''))
}

export const selectPlatformList = (state) => state.subscriptions.platform
export const selectPlatformPage = (state) =>
  state.subscriptions.keptPlatform[platformQuery(state.subscriptions.platform.filters)]?.data ?? null

export const selectSubscriptionHistory = (state) => state.subscriptions.history
export const selectHistoryPage = (schoolId) => (state) =>
  state.subscriptions.keptHistory[historyKey(schoolId, state.subscriptions.history.filters)]?.data ?? null

export default subscriptionsSlice.reducer
