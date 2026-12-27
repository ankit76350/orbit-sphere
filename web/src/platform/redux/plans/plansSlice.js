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
 * One plan's versions (plans #9): GET /platform/plans/{code}/versions, kept by code under the
 * same rules.
 *
 * A new draft (plans #1): POST /platform/plans/drafts. A success forgets every kept list, so the
 * next look at the list asks again and shows it.
 *
 * status:  'idle'     nothing asked yet
 *          'loading'  a request is in flight (the last page, if any, stays on screen meanwhile)
 *          'ready'    `page` holds the answer for the current filters
 *          'failed'   the latest request was refused; `error` says why
 */

const FRESH_FOR = 5 * 60 * 1000 // how long a kept answer is trusted
const KEEP_AT_MOST = 20 // kept answers; the oldest goes when a new one arrives

// sort '' is the backend's own order: plan code A to Z, newest version first, which reads as a menu.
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

/** Asks for every version of one plan. Free when a fresh answer is kept or the same code is in flight. */
export const loadVersions = createAsyncThunk(
  'platformPlans/loadVersions',
  async ({ code }, { rejectWithValue }) => {
    try {
      return { code, data: await api.get(`/platform/plans/${encodeURIComponent(code)}/versions`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ code, force }, { getState }) => {
      const s = getState().plans
      if (s.history.status === 'loading' && s.history.code === code) return false
      if (!force && isFresh(s.keptVersions[code])) return false
      return true
    },
  },
)

// Which box a refusal belongs under, when the backend answers with a code rather than fieldErrors.
const FIELD_OF_CODE = {
  PLAN_CODE_TAKEN: 'planCode', PLAN_CODE_INVALID: 'planCode', PLAN_CODE_REQUIRED: 'planCode',
  CURRENCY_INVALID: 'currencyCode', PRICE_NEGATIVE: 'listPrice', PRICE_TOO_PRECISE: 'listPrice',
  LIMIT_TOO_LOW: 'maxStudents', INVALID_SELLING_WINDOW: 'effectiveUntil', INVALID_VALUE: 'billingCycle',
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

const plansSlice = createSlice({
  name: 'platformPlans',
  initialState: {
    filters: defaultFilters, page: null, status: 'idle', error: null, loadingKey: null, latest: null, kept: {},
    history: { code: null, status: 'idle', error: null, errorCode: null }, keptVersions: {},
    create: { busy: false, error: null, fieldErrors: {}, created: null },
  },
  reducers: {
    resetCreate(state) {
      state.create = { busy: false, error: null, fieldErrors: {}, created: null }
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

      .addCase(loadVersions.pending, (state, action) => {
        state.history = { code: action.meta.arg.code, status: 'loading', error: null, errorCode: null }
      })
      .addCase(loadVersions.fulfilled, (state, action) => {
        const { code, data } = action.payload
        state.keptVersions[code] = { data, at: Date.now() }
        const codes = Object.keys(state.keptVersions)
        if (codes.length > KEEP_AT_MOST) delete state.keptVersions[codes[0]]
        if (state.history.code === code) state.history.status = 'ready'
      })
      .addCase(loadVersions.rejected, (state, action) => {
        if (state.history.code !== action.meta.arg.code) return
        state.history.status = 'failed'
        state.history.errorCode = action.payload?.code ?? null
        state.history.error = action.payload?.message || action.error?.message || 'Could not load the plan.'
      })

      .addCase(createPlan.pending, (state) => {
        state.create = { busy: true, error: null, fieldErrors: {}, created: null }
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
        const field = FIELD_OF_CODE[refusal?.code]
        if (field) {
          state.create.fieldErrors[field] = refusal.message
        } else {
          state.create.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not save the plan.')
        }
      })
  },
})

export const { setFilters, resetCreate } = plansSlice.actions

export const selectPlanFilters = (state) => state.plans.filters
export const selectPlanPage = (state) => state.plans.page
export const selectPlansStatus = (state) => state.plans.status
export const selectPlansError = (state) => state.plans.error

export const selectPlanHistory = (state) => state.plans.history
export const selectPlanCreate = (state) => state.plans.create
export const selectPlanVersions = (code) => (state) => state.plans.keptVersions[code]?.data ?? null

export default plansSlice.reducer
