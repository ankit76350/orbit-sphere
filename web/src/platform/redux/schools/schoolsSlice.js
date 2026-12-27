import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * The operator's school list (core G1): GET /platform/schools, searched, filtered, sorted, paged.
 *
 * Every answer is kept for a while, keyed by the exact query it answered. Opening the page again,
 * turning back a page, or putting a filter back the way it was shows the kept answer and asks the
 * backend nothing. Only a query nobody has asked in the last FRESH_FOR, or the Refresh button,
 * costs a call.
 *
 * One school (core G2): GET /platform/schools/{id}, kept by id under the same rules.
 *
 * status:  'idle'     nothing asked yet
 *          'loading'  a request is in flight (the last page, if any, stays on screen meanwhile)
 *          'ready'    `page` holds the answer for the current filters
 *          'failed'   the latest request was refused; `error` says why
 */

const FRESH_FOR = 5 * 60 * 1000 // how long a kept answer is trusted
const KEEP_AT_MOST = 20 // kept answers; the oldest goes when a new one arrives

export const defaultFilters = { search: '', status: '', sort: 'createdAt,desc', page: 0, size: 20 }

function toQuery(filters) {
  const q = new URLSearchParams()
  if (filters.search.trim()) q.set('search', filters.search.trim())
  if (filters.status) q.set('status', filters.status)
  q.set('sort', filters.sort)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}

const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR

/**
 * Asks for the current filters. `loadSchools()` is free when the answer is already kept and
 * fresh, or when the very same question is already in flight; `loadSchools({ force: true })`
 * always asks.
 */
export const loadSchools = createAsyncThunk(
  'platformSchools/load',
  async (_, { getState, rejectWithValue }) => {
    const key = toQuery(getState().schools.filters)
    try {
      return { key, data: await api.get(`/platform/schools?${key}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().schools
      const key = toQuery(s.filters)
      if (s.status === 'loading' && s.loadingKey === key) return false
      if (!arg?.force && isFresh(s.kept[key])) return false
      return true
    },
  },
)

/** Asks for one school by id. Free when a fresh answer is kept or the same id is in flight. */
export const loadSchool = createAsyncThunk(
  'platformSchools/loadOne',
  async ({ id }, { rejectWithValue }) => {
    try {
      return { id, data: await api.get(`/platform/schools/${encodeURIComponent(id)}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ id, force }, { getState }) => {
      const s = getState().schools
      if (s.detail.status === 'loading' && s.detail.id === id) return false
      if (!force && isFresh(s.keptOne[id])) return false
      return true
    },
  },
)

const schoolsSlice = createSlice({
  name: 'platformSchools',
  initialState: {
    filters: defaultFilters, page: null, status: 'idle', error: null, loadingKey: null, latest: null, kept: {},
    detail: { id: null, status: 'idle', error: null, code: null }, keptOne: {},
  },
  reducers: {
    // A plan change (plans #16) can take the school active. Its kept record and every kept list
    // page it sits on are forgotten, so the next look at either asks again.
    forgetSchool(state, action) {
      const id = action.payload
      delete state.keptOne[id]
      for (const key of Object.keys(state.kept)) {
        if (state.kept[key].data.content.some((r) => r.schoolId === id)) delete state.kept[key]
      }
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
      .addCase(loadSchools.pending, (state, action) => {
        state.status = 'loading'
        state.error = null
        state.loadingKey = toQuery(state.filters)
        state.latest = action.meta.requestId
      })
      .addCase(loadSchools.fulfilled, (state, action) => {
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
      .addCase(loadSchools.rejected, (state, action) => {
        if (action.meta.requestId !== state.latest) return
        state.status = 'failed'
        state.loadingKey = null
        state.error = action.payload?.message || action.error?.message || 'Could not load the schools.'
      })

      .addCase(loadSchool.pending, (state, action) => {
        state.detail = { id: action.meta.arg.id, status: 'loading', error: null, code: null }
      })
      .addCase(loadSchool.fulfilled, (state, action) => {
        const { id, data } = action.payload
        state.keptOne[id] = { data, at: Date.now() }
        const ids = Object.keys(state.keptOne)
        if (ids.length > KEEP_AT_MOST) delete state.keptOne[ids[0]]
        if (state.detail.id === id) state.detail.status = 'ready'
      })
      .addCase(loadSchool.rejected, (state, action) => {
        if (state.detail.id !== action.meta.arg.id) return
        state.detail.status = 'failed'
        state.detail.code = action.payload?.code ?? null
        state.detail.error = action.payload?.message || action.error?.message || 'Could not load the school.'
      })
  },
})

export const { setFilters, forgetSchool } = schoolsSlice.actions

export const selectSchoolFilters = (state) => state.schools.filters
export const selectSchoolPage = (state) => state.schools.page
export const selectSchoolsStatus = (state) => state.schools.status
export const selectSchoolsError = (state) => state.schools.error

export const selectSchoolDetail = (state) => state.schools.detail
export const selectSchool = (id) => (state) => state.schools.keptOne[id]?.data ?? null
/** The list row for this id, if a kept page has it: enough to draw the header before G2 answers. */
export const selectSchoolRow = (id) => (state) => {
  for (const { data } of Object.values(state.schools.kept)) {
    const row = data.content.find((r) => r.schoolId === id)
    if (row) return row
  }
  return null
}

export default schoolsSlice.reducer
