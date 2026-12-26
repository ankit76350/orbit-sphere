import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Who is signed in to the school area: GET /auth/me (identity #5).
 *
 * status:  'unknown'  nothing asked yet
 *          'checking' GET /auth/me is in flight
 *          'ready'    answered: `me` is the signed-in person, or null when nobody is
 *
 * Two answers in `me` decide what the area shows:
 *   needsSchoolSetup  true  = the owner has no school yet, so /school/setup comes first
 *   current           the open school membership, with schoolName and personType
 *
 * Signing in itself happens in the public area (/sign-in); this slice asks the cookie who it
 * belongs to, sets up the owner's school (identity #8), and clears the cookie on sign out.
 */

// Asked once when the school area opens. A refusal just means nobody is signed in.
export const checkMe = createAsyncThunk('schoolAuth/checkMe', async () => {
  try {
    return await api.get('/auth/me')
  } catch {
    return null
  }
})

// POST /auth/school-setup with { school, you }. A 200 is the same body as /auth/me, with the
// school filled in and needsSchoolSetup false, so `me` is simply replaced.
export const setUpSchool = createAsyncThunk('schoolAuth/setUpSchool', async (body, { rejectWithValue }) => {
  try {
    return await api.post('/auth/school-setup', body)
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

// POST /auth/change-password with { currentPassword, newPassword }. 204 keeps this device signed in
// and ends every other one. A wrong current password is a 400 that says how many tries are left.
export const changePassword = createAsyncThunk('schoolAuth/changePassword', async (body, { rejectWithValue }) => {
  try {
    await api.post('/auth/change-password', body)
    return null
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const signOut = createAsyncThunk('schoolAuth/signOut', async () => {
  try { await api.post('/auth/sign-out') } catch { /* the cookie is gone either way */ }
  return null
})

// One message per box, the first the backend gave. The request nests fields under "school" and
// "you", so the keys come back as "school.schoolName"; the form knows them as "schoolName".
function firstMessagePerField(fieldErrors) {
  return Object.fromEntries(
    Object.entries(fieldErrors || {}).map(([field, messages]) => [field.split('.').pop(), [].concat(messages)[0]]),
  )
}

const authSlice = createSlice({
  name: 'schoolAuth',
  initialState: {
    me: null,
    status: 'unknown',
    setup: { busy: false, error: null, fieldErrors: {} },
    passwordChange: { busy: false, done: false, error: null, fieldErrors: {} },
  },
  reducers: {
    resetPasswordChange(state) {
      state.passwordChange = { busy: false, done: false, error: null, fieldErrors: {} }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(checkMe.pending, (state) => { if (state.status === 'unknown') state.status = 'checking' })
      .addCase(checkMe.fulfilled, (state, action) => { state.me = action.payload; state.status = 'ready' })
      .addCase(checkMe.rejected, (state) => { state.me = null; state.status = 'ready' })

      .addCase(setUpSchool.pending, (state) => {
        state.setup.busy = true
        state.setup.error = null
        state.setup.fieldErrors = {}
      })
      .addCase(setUpSchool.fulfilled, (state, action) => {
        state.setup.busy = false
        state.me = action.payload
      })
      .addCase(setUpSchool.rejected, (state, action) => {
        state.setup.busy = false
        const refusal = action.payload
        state.setup.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        // A taken web address belongs under its own box, not above the button.
        if (refusal?.code === 'SUBDOMAIN_TAKEN' || refusal?.code === 'SUBDOMAIN_RESERVED') {
          state.setup.fieldErrors.subdomain = refusal.message
        } else {
          state.setup.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not set up the school.')
        }
      })

      .addCase(changePassword.pending, (state) => {
        state.passwordChange = { busy: true, done: false, error: null, fieldErrors: {} }
      })
      .addCase(changePassword.fulfilled, (state) => {
        state.passwordChange.busy = false
        state.passwordChange.done = true
        if (state.me) state.me.mustChangePassword = false
      })
      .addCase(changePassword.rejected, (state, action) => {
        state.passwordChange.busy = false
        const refusal = action.payload
        state.passwordChange.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.passwordChange.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not change the password.')
      })

      .addCase(signOut.fulfilled, (state) => { state.me = null })
  },
})

export const { resetPasswordChange } = authSlice.actions
export const selectMe = (state) => state.auth.me
export const selectAuthStatus = (state) => state.auth.status
export const selectSetup = (state) => state.auth.setup
export const selectPasswordChange = (state) => state.auth.passwordChange

export default authSlice.reducer
