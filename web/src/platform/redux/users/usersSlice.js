import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Every platform user (identity #20): GET /platform/users, the oldest first, not paged since
 * there are only ever a few. Asked once and kept for FRESH_FOR; opening the page again shows the
 * kept answer and asks nothing. Only Refresh or Try again forces a call.
 *
 * Added-by is an account id on each row, so the name is looked up in the same list rather than
 * asked for: whoever added a platform user is a platform user too, or was.
 *
 * The actions:
 *   add       (identity #19)  POST   /platform/users                 name, email and a first password; both password and code are emailed
 *   reinvite  (identity #22)  POST   /platform/users/{id}/reinvite  a new password; it and a new code are emailed
 *   remove    (identity #21)  DELETE /platform/users/{id}           the account stays, only the platform access goes
 * Each answers for one row, so the kept list is patched rather than asked again. They share one
 * `act` slot: only one box is open at a time.
 */

const FRESH_FOR = 5 * 60 * 1000
const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR
const userUrl = (id) => `/platform/users/${encodeURIComponent(id)}`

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

export const addUser = createAsyncThunk('platformUsers/add', async ({ fullName, emailAddress, password }, { rejectWithValue }) => {
  try {
    return await api.post('/platform/users', { fullName, emailAddress, password })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const reinviteUser = createAsyncThunk('platformUsers/reinvite', async ({ id, password }, { rejectWithValue }) => {
  try {
    return await api.post(`${userUrl(id)}/reinvite`, { password })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const removeUser = createAsyncThunk('platformUsers/remove', async ({ id }, { rejectWithValue }) => {
  try {
    await api.delete(userUrl(id))
    return { id }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message })
  }
})

// A refusal that is really about one box: shown under it rather than as a general error.
const FIELD_OF_CODE = { PASSWORD_TOO_WEAK: 'password', ACCOUNT_ALREADY_EXISTS: 'emailAddress' }

function firstMessagePerField(fieldErrors) {
  const out = {}
  for (const [field, messages] of Object.entries(fieldErrors ?? {})) out[field] = Array.isArray(messages) ? messages[0] : messages
  return out
}

const idleAct = { busy: false, error: null, fieldErrors: {}, done: false, answer: null }

const usersSlice = createSlice({
  name: 'platformUsers',
  initialState: { kept: null, status: 'idle', error: null, act: idleAct },
  reducers: {
    resetAct(state) {
      state.act = idleAct
    },
  },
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

      .addCase(addUser.fulfilled, (state, action) => {
        const user = action.payload
        // The answer is the new row; the list is the oldest first, so it goes on the end.
        if (state.kept) {
          state.kept.data = [...state.kept.data, {
            userAccountDocsId: user.userAccountDocsId, fullName: user.fullName, emailAddress: user.emailAddress,
            platformUserSince: user.platformUserSince, platformUserAddedByDocsId: user.platformUserAddedByDocsId, status: user.status,
          }]
        }
        state.act = { ...idleAct, done: true, answer: { emailSent: user.emailSent, nextStep: user.nextStep } }
      })
      .addCase(reinviteUser.fulfilled, (state, action) => {
        const user = action.payload
        // The answer is the row as it is now, so the kept list is patched in place.
        if (state.kept) {
          state.kept.data = state.kept.data.map((u) => (u.userAccountDocsId === user.userAccountDocsId
            ? { ...u, fullName: user.fullName, emailAddress: user.emailAddress, status: user.status, platformUserSince: user.platformUserSince, platformUserAddedByDocsId: user.platformUserAddedByDocsId }
            : u))
        }
        state.act = { ...idleAct, done: true, answer: { emailSent: user.emailSent, nextStep: user.nextStep } }
      })
      .addCase(removeUser.fulfilled, (state, action) => {
        if (state.kept) state.kept.data = state.kept.data.filter((u) => u.userAccountDocsId !== action.payload.id)
        state.act = { ...idleAct, done: true }
      })

      .addMatcher(isAnyOf(addUser.pending, reinviteUser.pending, removeUser.pending), (state) => {
        state.act = { ...idleAct, busy: true }
      })
      .addMatcher(isAnyOf(addUser.rejected, reinviteUser.rejected, removeUser.rejected), (state, action) => {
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

export const { resetAct } = usersSlice.actions

export const selectUsersStatus = (state) => state.users.status
export const selectUsersError = (state) => state.users.error
/** The kept list, fresh or not: the last answer stays on screen while a new one loads. */
export const selectUsers = (state) => state.users.kept?.data ?? null
export const selectUsersAct = (state) => state.users.act

export default usersSlice.reducer
