import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Who is signed in to the platform.
 *
 * status:  'unknown'  nothing asked yet
 *          'checking' GET /platform/auth/me is in flight
 *          'ready'    answered: `me` is the platform user, or null when nobody is signed in
 */

// Asked once when the platform area opens. A refusal just means nobody is signed in.
export const checkMe = createAsyncThunk('platformAuth/checkMe', async () => {
  try {
    return await api.get('/platform/auth/me')
  } catch {
    return null
  }
})

// POST /platform/auth/sign-in: login, password and the access key. The backend checks the key,
// then the password, then that the account is a platform user.
export const signIn = createAsyncThunk('platformAuth/signIn', async ({ login, password }, { rejectWithValue }) => {
  try {
    return await api.post('/platform/auth/sign-in', {
      login,
      password,
      accessKey: import.meta.env.VITE_PLATFORM_ACCESS_KEY,
    })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message })
  }
})

// POST /auth/change-password with { currentPassword, newPassword }. 204 keeps this device signed in
// and ends every other one. A platform user added with #19 must do this first (mustChangePassword).
export const changePassword = createAsyncThunk('platformAuth/changePassword', async (body, { rejectWithValue }) => {
  try {
    await api.post('/auth/change-password', body)
    return null
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

// One message per box, the first the backend gave.
function firstMessagePerField(fieldErrors) {
  return Object.fromEntries(
    Object.entries(fieldErrors || {}).map(([field, messages]) => [field, [].concat(messages)[0]]),
  )
}

export const signOut = createAsyncThunk('platformAuth/signOut', async () => {
  try { await api.post('/auth/sign-out') } catch { /* the cookie is gone either way */ }
  return null
})

const authSlice = createSlice({
  name: 'platformAuth',
  initialState: {
    me: null,
    status: 'unknown',
    signingIn: false,
    error: null,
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

      .addCase(signIn.pending, (state) => { state.signingIn = true; state.error = null })
      .addCase(signIn.fulfilled, (state, action) => { state.me = action.payload; state.signingIn = false; state.status = 'ready' })
      .addCase(signIn.rejected, (state, action) => {
        state.signingIn = false
        state.error = action.payload?.message || action.error?.message || 'Could not sign in.'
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
export const selectSigningIn = (state) => state.auth.signingIn
export const selectAuthError = (state) => state.auth.error
export const selectPasswordChange = (state) => state.auth.passwordChange

export default authSlice.reducer
