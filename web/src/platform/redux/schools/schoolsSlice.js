import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * The operator's school list (core G1): GET /platform/schools, searched, filtered, sorted, paged.
 *
 * status:  'idle'     nothing asked yet
 *          'loading'  a request is in flight (the last page, if any, stays on screen meanwhile)
 *          'ready'    `page` holds the latest answer
 *          'failed'   the latest request was refused; `error` says why
 */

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

export const loadSchools = createAsyncThunk('platformSchools/load', async (filters, { rejectWithValue }) => {
  try {
    return await api.get(`/platform/schools?${toQuery(filters)}`)
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message })
  }
})

const schoolsSlice = createSlice({
  name: 'platformSchools',
  initialState: { filters: defaultFilters, page: null, status: 'idle', error: null, latest: null },
  reducers: {
    // Any change other than turning the page starts again from the first page.
    setFilters(state, action) {
      const next = { ...state.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.filters = next
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadSchools.pending, (state, action) => {
        state.status = 'loading'
        state.error = null
        state.latest = action.meta.requestId
      })
      // Only the newest request may answer: typing fast fires several, and a slow old one must not
      // overwrite the list the person is actually looking for.
      .addCase(loadSchools.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.latest) return
        state.page = action.payload
        state.status = 'ready'
      })
      .addCase(loadSchools.rejected, (state, action) => {
        if (action.meta.requestId !== state.latest) return
        state.status = 'failed'
        state.error = action.payload?.message || action.error?.message || 'Could not load the schools.'
      })
  },
})

export const { setFilters } = schoolsSlice.actions

export const selectSchoolFilters = (state) => state.schools.filters
export const selectSchoolPage = (state) => state.schools.page
export const selectSchoolsStatus = (state) => state.schools.status
export const selectSchoolsError = (state) => state.schools.error

export default schoolsSlice.reducer
