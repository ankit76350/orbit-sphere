import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * The plan catalogue (plans #8): GET /platform/plans, searched, filtered, sorted, paged.
 *
 * Every answer is kept for a while, keyed by the exact query it answered. Opening the page again,
 * turning back a page, or putting a filter back the way it was shows the kept answer and asks the
 * backend nothing. Only a query nobody has asked in the last FRESH_FOR, or the Refresh button,
 * costs a call.
 *
 * A new draft (plans #1): POST /platform/plans/drafts. A success forgets every kept list, so the
 * next look at the list asks again and shows it.
 *
 * One plan in full (plans #10): GET /platform/plans/{code}, kept by code. The five actions —
 * edit (#2), set features (#3), publish (#4), retire (#6), list it publicly or not (#7) — write
 * their answer straight into that kept copy and forget the kept list, so the next look at the
 * list asks again. One state slot, `act`, serves all five: only one box is open at a time.
 *
 * The plan menu (#8 again, every plan, one page of 100): what the change-plan box offers.
 * Kept under its own query key in the same `kept` map, so it is forgotten whenever a list is.
 *
 * A plan is its code: there is no version. A new price means a new plan with a new code, which
 * may carry the same name.
 *
 * status:  'idle'     nothing asked yet
 *          'loading'  a request is in flight (the last page, if any, stays on screen meanwhile)
 *          'ready'    `page` holds the answer for the current filters
 *          'failed'   the latest request was refused; `error` says why
 */

const FRESH_FOR = 5 * 60 * 1000 // how long a kept answer is trusted
const KEEP_AT_MOST = 20 // kept answers; the oldest goes when a new one arrives

// sort '' is the backend's own order: plan code A to Z, which reads as a menu.
export const defaultFilters = { search: '', status: '', publiclyAvailable: '', sort: '', page: 0, size: 20 }

function toQuery(filters) {
  const q = new URLSearchParams()
  if (filters.search.trim()) q.set('search', filters.search.trim())
  if (filters.status) q.set('status', filters.status)
  if (filters.publiclyAvailable) q.set('publiclyAvailable', filters.publiclyAvailable)
  if (filters.sort) q.set('sort', filters.sort)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}

const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR

/**
 * Asks for the current filters. `loadPlans()` is free when the answer is already kept and fresh,
 * or when the very same question is already in flight; `loadPlans({ force: true })` always asks.
 */
export const loadPlans = createAsyncThunk(
  'platformPlans/load',
  async (_, { getState, rejectWithValue }) => {
    const key = toQuery(getState().plans.filters)
    try {
      return { key, data: await api.get(`/platform/plans?${key}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().plans
      const key = toQuery(s.filters)
      if (s.status === 'loading' && s.loadingKey === key) return false
      if (!arg?.force && isFresh(s.kept[key])) return false
      return true
    },
  },
)

// Which box a refusal belongs under, when the backend answers with a code rather than fieldErrors.
const FIELD_OF_CODE = {
  PLAN_CODE_TAKEN: 'planCode', PLAN_CODE_INVALID: 'planCode', PLAN_CODE_REQUIRED: 'planCode',
  PRICE_NEGATIVE: 'listPrice', PRICE_TOO_PRECISE: 'listPrice',
  LIMIT_TOO_LOW: 'maxStudents', INVALID_SELLING_WINDOW: 'effectiveUntil',
  PLAN_NAME_REQUIRED: 'name',
}

// INVALID_VALUE is a wrong billing cycle or a wrong currency (a code that is not a real currency,
// since 2026-12-30). The backend names the field in its message, so the box is picked from that.
function fieldOfRefusal(refusal) {
  if (refusal?.code === 'INVALID_VALUE') {
    return /currencyCode/.test(refusal.message || '') ? 'currencyCode' : 'billingCycle'
  }
  return FIELD_OF_CODE[refusal?.code]
}

function firstMessagePerField(fieldErrors) {
  return Object.fromEntries(
    Object.entries(fieldErrors || {}).map(([field, messages]) => [field.split('.').pop(), [].concat(messages)[0]]),
  )
}

export const createPlan = createAsyncThunk('platformPlans/create', async (body, { rejectWithValue }) => {
  try {
    return await api.post('/platform/plans/drafts', body)
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

const idleAct = { busy: false, error: null, fieldErrors: {}, done: false }
const planUrl = (code) => `/platform/plans/${encodeURIComponent(code)}`

/** Asks for one plan with its features. Free when a fresh answer is kept or the same one is in flight. */
export const loadPlan = createAsyncThunk(
  'platformPlans/loadPlan',
  async ({ code }, { rejectWithValue }) => {
    try {
      return { key: code, data: await api.get(planUrl(code)) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ code, force }, { getState }) => {
      const s = getState().plans
      if (s.one.status === 'loading' && s.one.key === code) return false
      if (!force && isFresh(s.keptOne[code])) return false
      return true
    },
  },
)

// Every plan, one page: the menu a school may be moved onto (#16). Drafts and retired plans are
// listed too, greyed out, so the menu says why a plan cannot be chosen rather than hiding it.
const MENU_KEY = 'page=0&size=100'

export const loadPlanMenu = createAsyncThunk(
  'platformPlans/loadMenu',
  async (_, { rejectWithValue }) => {
    try {
      return { key: MENU_KEY, data: await api.get(`/platform/plans?${MENU_KEY}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().plans
      if (s.menu.status === 'loading') return false
      if (!arg?.force && isFresh(s.kept[MENU_KEY])) return false
      return true
    },
  },
)

export const updateDraft = createAsyncThunk('platformPlans/updateDraft', async ({ code, body }, { rejectWithValue }) => {
  try {
    return { key: code, data: await api.patch(planUrl(code), body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const setFeatures = createAsyncThunk('platformPlans/setFeatures', async ({ code, features }, { rejectWithValue }) => {
  try {
    return { key: code, data: await api.put(`${planUrl(code)}/features`, { features }) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const publishPlan = createAsyncThunk('platformPlans/publish', async ({ code, body }, { rejectWithValue }) => {
  try {
    return { key: code, data: await api.post(`${planUrl(code)}/publish`, body) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const retirePlan = createAsyncThunk('platformPlans/retire', async ({ code }, { rejectWithValue }) => {
  try {
    return { key: code, data: await api.post(`${planUrl(code)}/retire`) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const setAvailability = createAsyncThunk('platformPlans/setAvailability', async ({ code, publiclyAvailable }, { rejectWithValue }) => {
  try {
    return { key: code, data: await api.patch(`${planUrl(code)}/availability`, { publiclyAvailable }) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

// The actions that share the `act` slot and land their answer the same way.
const acts = [updateDraft, setFeatures, publishPlan, retirePlan, setAvailability]

const plansSlice = createSlice({
  name: 'platformPlans',
  initialState: {
    filters: defaultFilters, page: null, status: 'idle', error: null, loadingKey: null, latest: null, kept: {},
    create: { busy: false, error: null, fieldErrors: {}, created: null },
    one: { key: null, status: 'idle', error: null, errorCode: null }, keptOne: {},
    menu: { status: 'idle', error: null },
    act: idleAct,
  },
  reducers: {
    resetCreate(state) {
      state.create = { busy: false, error: null, fieldErrors: {}, created: null }
    },
    resetAct(state) {
      state.act = idleAct
    },
    // Any change other than turning the page starts again from the first page. If the answer
    // for the new filters is already kept and fresh, it is shown at once and nothing is asked.
    setFilters(state, action) {
      const next = { ...state.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.filters = next
      const kept = state.kept[toQuery(next)]
      if (isFresh(kept)) {
        state.page = kept.data
        state.status = 'ready'
        state.error = null
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadPlans.pending, (state, action) => {
        state.status = 'loading'
        state.error = null
        state.loadingKey = toQuery(state.filters)
        state.latest = action.meta.requestId
      })
      .addCase(loadPlans.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.kept[key] = { data, at: Date.now() }
        const keys = Object.keys(state.kept)
        if (keys.length > KEEP_AT_MOST) delete state.kept[keys[0]]
        // Only the newest request may change what is on screen: typing fast fires several, and
        // a slow old one must not overwrite the list the person is actually looking for.
        if (action.meta.requestId !== state.latest) return
        state.page = data
        state.status = 'ready'
        state.loadingKey = null
      })
      .addCase(loadPlans.rejected, (state, action) => {
        if (action.meta.requestId !== state.latest) return
        state.status = 'failed'
        state.loadingKey = null
        state.error = action.payload?.message || action.error?.message || 'Could not load the plans.'
      })

      .addCase(loadPlan.pending, (state, action) => {
        state.one = { key: action.meta.arg.code, status: 'loading', error: null, errorCode: null }
      })
      .addCase(loadPlan.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.keptOne[key] = { data, at: Date.now() }
        const keys = Object.keys(state.keptOne)
        if (keys.length > KEEP_AT_MOST) delete state.keptOne[keys[0]]
        if (state.one.key === key) state.one.status = 'ready'
      })
      .addCase(loadPlan.rejected, (state, action) => {
        if (state.one.key !== action.meta.arg.code) return
        state.one.status = 'failed'
        state.one.errorCode = action.payload?.code ?? null
        state.one.error = action.payload?.message || action.error?.message || 'Could not load the plan.'
      })

      .addCase(createPlan.pending, (state) => {
        state.create = { busy: true, error: null, fieldErrors: {}, created: null }
      })
      .addCase(loadPlanMenu.pending, (state) => {
        state.menu = { status: 'loading', error: null }
      })
      .addCase(loadPlanMenu.fulfilled, (state, action) => {
        state.kept[action.payload.key] = { data: action.payload.data, at: Date.now() }
        state.menu = { status: 'ready', error: null }
      })
      .addCase(loadPlanMenu.rejected, (state, action) => {
        state.menu = { status: 'failed', error: action.payload?.message || action.error?.message || 'Could not load the plans.' }
      })

      .addCase(createPlan.fulfilled, (state, action) => {
        state.create = { busy: false, error: null, fieldErrors: {}, created: action.payload }
        // Every kept list is now one plan short, so forget them: the next look asks again.
        state.kept = {}
      })
      .addCase(createPlan.rejected, (state, action) => {
        const refusal = action.payload
        state.create.busy = false
        state.create.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        const field = fieldOfRefusal(refusal)
        if (field) {
          state.create.fieldErrors[field] = refusal.message
        } else {
          state.create.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not save the plan.')
        }
      })
      // The five actions share one slot and one way of landing their answer.
      .addMatcher((a) => acts.some((t) => t.pending.type === a.type), (state) => {
        state.act = { ...idleAct, busy: true }
      })
      .addMatcher((a) => acts.some((t) => t.fulfilled.type === a.type), (state, action) => {
        const { key, data } = action.payload
        const kept = state.keptOne[key]
        if (kept) {
          // #2, #4, #6 and #7 answer with the plan minus its features; #3 answers with the features only.
          const merged = { ...kept.data, ...data }
          if (!('features' in data)) merged.features = kept.data.features
          if (!('note' in data)) merged.note = null
          kept.data = merged
          kept.at = Date.now()
        }
        state.kept = {}
        state.act = { ...idleAct, done: true }
      })
      .addMatcher((a) => acts.some((t) => t.rejected.type === a.type), (state, action) => {
        const refusal = action.payload
        state.act.busy = false
        state.act.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        const field = fieldOfRefusal(refusal)
        if (field && action.type !== setFeatures.rejected.type) {
          state.act.fieldErrors[field] = refusal.message
        } else {
          state.act.error = refusal?.message || action.error?.message || 'Could not save.'
        }
      })
  },
})

export const { setFilters, resetCreate, resetAct } = plansSlice.actions

export const selectPlanFilters = (state) => state.plans.filters
export const selectPlanPage = (state) => state.plans.page
export const selectPlansStatus = (state) => state.plans.status
export const selectPlansError = (state) => state.plans.error

export const selectPlanCreate = (state) => state.plans.create
export const selectPlanOne = (state) => state.plans.one
export const selectPlan = (code) => (state) => state.plans.keptOne[code]?.data ?? null
export const selectPlanAct = (state) => state.plans.act
export const selectPlanMenu = (state) => state.plans.kept[MENU_KEY]?.data?.content ?? null
export const selectPlanMenuState = (state) => state.plans.menu

export default plansSlice.reducer
