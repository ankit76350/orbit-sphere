import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Who can use the school (identity #15): GET /schools/current/memberships, one page at a time, the
 * newest first, each row a membership with its login beside it. Filtered by status, role and kind
 * of person in the database. Every answer is kept for FRESH_FOR keyed by the exact query, so
 * turning a page back or putting a filter back asks nothing; only Refresh or Try again forces a
 * call. Only a SCHOOL_ADMIN may ask; the page does not ask for anybody else.
 *
 * Inviting a staff member (identity #12): POST /schools/current/staff/{id}/user-account with the
 * roles. The answer is the invite, not the row with its login, so a new invite drops the kept
 * pages and the page asks once more; an invite sent again only changes that row's roles, so it
 * is patched in place.
 *
 * The staff to pick from (people, GET /schools/current/staff) are asked by name, kept keyed by
 * what was typed, so the same search is never asked twice within FRESH_FOR.
 */

const FRESH_FOR = 5 * 60 * 1000
const KEEP_AT_MOST = 12
const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR

function trim(map) {
  const keys = Object.keys(map)
  if (keys.length > KEEP_AT_MOST) delete map[keys[0]]
}

export const defaultFilters = { status: '', roleKey: '', personType: '', page: 0, size: 20 }

function listQuery(filters) {
  const q = new URLSearchParams()
  if (filters.status) q.set('status', filters.status)
  if (filters.roleKey) q.set('roleKey', filters.roleKey)
  if (filters.personType) q.set('personType', filters.personType)
  q.set('page', filters.page)
  q.set('size', filters.size)
  return q.toString()
}

export const loadMemberships = createAsyncThunk(
  'schoolAccess/load',
  async (_, { getState, rejectWithValue }) => {
    const key = listQuery(getState().access.list.filters)
    try {
      return { key, data: await api.get(`/schools/current/memberships?${key}`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().access
      const key = listQuery(s.list.filters)
      if (s.list.status === 'loading' && s.list.loadingKey === key) return false
      if (!arg?.force && isFresh(s.kept[key])) return false
      return true
    },
  },
)

// The first hundred staff whose name matches, by name. '' is the first hundred of everybody.
export const loadStaffMenu = createAsyncThunk(
  'schoolAccess/loadStaffMenu',
  async (search, { rejectWithValue }) => {
    const q = new URLSearchParams({ page: 0, size: 100, sort: 'fullName,asc' })
    if (search) q.set('search', search)
    try {
      const page = await api.get(`/schools/current/staff?${q}`)
      return { search, rows: page.content }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (search, { getState }) => {
      const s = getState().access.staffMenu
      if (s.loading === search) return false
      return !isFresh(s.kept[search])
    },
  },
)

export const inviteStaff = createAsyncThunk('schoolAccess/invite', async ({ staffId, roleKeys }, { rejectWithValue }) => {
  try {
    return await api.post(`/schools/current/staff/${encodeURIComponent(staffId)}/user-account`, { roleKeys })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

// A refusal that is really about one box: shown under it rather than as a general error.
const FIELD_OF_CODE = { ROLE_NOT_FOUND: 'roleKeys', STAFF_NOT_FOUND: 'staffId' }

function firstMessagePerField(fieldErrors) {
  const out = {}
  for (const [field, messages] of Object.entries(fieldErrors ?? {})) out[field] = Array.isArray(messages) ? messages[0] : messages
  return out
}

const idleAct = { busy: false, error: null, fieldErrors: {}, done: false, answer: null }

const accessSlice = createSlice({
  name: 'schoolAccess',
  initialState: {
    list: { filters: defaultFilters, status: 'idle', error: null, loadingKey: null, latest: null },
    kept: {},
    staffMenu: { kept: {}, loading: null, error: null },
    act: idleAct,
  },
  reducers: {
    // A filter change goes back to the first page; turning a page keeps the filters.
    setFilters(state, action) {
      const next = { ...state.list.filters, ...action.payload }
      if (!('page' in action.payload)) next.page = 0
      state.list.filters = next
    },
    resetAct(state) {
      state.act = idleAct
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadMemberships.pending, (state, action) => {
        state.list.status = 'loading'
        state.list.error = null
        state.list.loadingKey = listQuery(state.list.filters)
        state.list.latest = action.meta.requestId
      })
      .addCase(loadMemberships.fulfilled, (state, action) => {
        const { key, data } = action.payload
        state.kept[key] = { data, at: Date.now() }
        trim(state.kept)
        if (action.meta.requestId !== state.list.latest) return
        state.list.status = 'ready'
        state.list.loadingKey = null
      })
      .addCase(loadMemberships.rejected, (state, action) => {
        if (action.meta.requestId !== state.list.latest) return
        state.list.status = 'failed'
        state.list.loadingKey = null
        state.list.error = action.payload?.message || action.error?.message || 'Could not load who can use the school.'
      })

      .addCase(loadStaffMenu.pending, (state, action) => {
        state.staffMenu.loading = action.meta.arg
        state.staffMenu.error = null
      })
      .addCase(loadStaffMenu.fulfilled, (state, action) => {
        const { search, rows } = action.payload
        state.staffMenu.kept[search] = { data: rows, at: Date.now() }
        trim(state.staffMenu.kept)
        if (state.staffMenu.loading === search) state.staffMenu.loading = null
      })
      .addCase(loadStaffMenu.rejected, (state, action) => {
        if (state.staffMenu.loading === action.meta.arg) state.staffMenu.loading = null
        state.staffMenu.error = action.payload?.message || action.error?.message || 'Could not load the staff.'
      })

      .addCase(inviteStaff.pending, (state) => {
        state.act = { ...idleAct, busy: true }
      })
      .addCase(inviteStaff.fulfilled, (state, action) => {
        const invite = action.payload
        if (invite.sentAgain) {
          // The same row, with its roles replaced: patched on every kept page that has it.
          for (const kept of Object.values(state.kept)) {
            kept.data.content = kept.data.content.map((m) => (m.schoolMembershipDocsId === invite.schoolMembershipDocsId
              ? { ...m, roleKeys: invite.roleKeys, status: invite.status }
              : m))
          }
        } else {
          // A new row the answer does not carry in full (no login fields): the list is asked once more.
          state.kept = {}
        }
        state.act = { ...idleAct, done: true, answer: invite }
      })
      .addCase(inviteStaff.rejected, (state, action) => {
        const refusal = action.payload
        state.act.busy = false
        state.act.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        const field = FIELD_OF_CODE[refusal?.code]
        if (field) {
          state.act.fieldErrors[field] = refusal.message
        } else {
          state.act.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not send the invite.')
        }
      })
  },
})

export const { setFilters, resetAct } = accessSlice.actions

export const selectList = (state) => state.access.list
/** The kept page for the filters as they are now, fresh or not; null until it has been asked. */
export const selectPage = (state) => state.access.kept[listQuery(state.access.list.filters)]?.data ?? null
export const selectStaffMenu = (state) => state.access.staffMenu
export const selectAct = (state) => state.access.act

export default accessSlice.reducer
