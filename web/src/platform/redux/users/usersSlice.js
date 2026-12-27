import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Every platform user (identity #20): GET /platform/users, the oldest first, not paged since
 * there are only ever a few. Asked once and kept for FRESH_FOR; opening the page again shows the
 * kept answer and asks nothing. Only Refresh or Try again forces a call.
 *
 * Added-by is an account id on each row, so the name is looked up in the same list rather than
 * asked for: whoever added a platform user is a platform user too, or was.
 */

const FRESH_FOR = 5 * 60 * 1000
const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR

export const loadUsers = createAsyncThunk(
  'platformUsers/load',
  async (_, { rejectWithValue }) => {
    try {
      return await api.get('/platform/users')
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: (arg, { getState }) => {
      const s = getState().users
      if (s.status === 'loading') return false
      if (!arg?.force && isFresh(s.kept)) return false
      return true
    },
  },
)

const usersSlice = createSlice({
  name: 'platformUsers',
  initialState: { kept: null, status: 'idle', error: null },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadUsers.pending, (state) => { state.status = 'loading'; state.error = null })
      .addCase(loadUsers.fulfilled, (state, action) => {
        state.kept = { data: action.payload, at: Date.now() }
        state.status = 'ready'
      })
      .addCase(loadUsers.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload?.message || action.error?.message || 'Could not load the platform users.'
      })
  },
})

export const selectUsersStatus = (state) => state.users.status
export const selectUsersError = (state) => state.users.error
/** The kept list, fresh or not: the last answer stays on screen while a new one loads. */
export const selectUsers = (state) => state.users.kept?.data ?? null

export default usersSlice.reducer
