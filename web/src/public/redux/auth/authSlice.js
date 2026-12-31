import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * Signing up and signing in, for the public pages.
 *
 * signUp:       POST /auth/sign-up with { fullName, emailAddress, phoneCountryCode, phoneNumber, password }.
 *               201 means a 6-digit code was emailed; the account cannot sign in until it is entered.
 * verifyEmail:  POST /auth/verify-email with { emailAddress, code, password }. 200 confirms the
 *               account and signs them in: the answer is who they are, and the cookies are set.
 * resendCode:   POST /auth/resend-code with { emailAddress, purpose }. 200 says a new code went
 *               out; 429 says how long to wait before asking again.
 * signIn:       POST /auth/sign-in with { login, password }. 200 is who they are, cookies set.
 * checkMe:      GET /auth/me, asked once when a public page opens, so the top bar can offer
 *               "Go to your school" instead of Sign in to somebody already signed in.
 * signOut:      POST /auth/sign-out. Always 204, even with no cookie, so it never fails.
 * forgotPassword: POST /auth/forgot-password with { emailAddress }. 200 says whether a reset
 *               code went out (codeSent) and in which words to tell them (nextStep).
 * resetPassword: POST /auth/reset-password with { login, code, newPassword }. 200 is who they
 *               are, signed in here and out everywhere else.
 */
export const signUp = createAsyncThunk('publicAuth/signUp', async (form, { rejectWithValue }) => {
  // An empty box is left out, so "no phone" is sent as no phone and not as "". The country code
  // goes only with a number.
  const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
  if (!body.phoneNumber) delete body.phoneCountryCode
  try {
    return await api.post('/auth/sign-up', body)
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const verifyEmail = createAsyncThunk('publicAuth/verifyEmail', async ({ emailAddress, code, password }, { rejectWithValue }) => {
  try {
    return await api.post('/auth/verify-email', { emailAddress, code, password })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const resendCode = createAsyncThunk('publicAuth/resendCode', async ({ emailAddress, purpose = 'VERIFY_EMAIL' }, { rejectWithValue }) => {
  try {
    return await api.post('/auth/resend-code', { emailAddress, purpose })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message })
  }
})

// A refusal just means nobody is signed in on this browser.
export const checkMe = createAsyncThunk('publicAuth/checkMe', async () => {
  try {
    return await api.get('/auth/me')
  } catch {
    return null
  }
})

export const signOut = createAsyncThunk('publicAuth/signOut', async () => {
  try { await api.post('/auth/sign-out') } catch { /* the cookies are cleared either way */ }
  return null
})

export const signIn = createAsyncThunk('publicAuth/signIn', async ({ login, password }, { rejectWithValue }) => {
  try {
    return await api.post('/auth/sign-in', { login, password })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

// POST /auth/accept-invite with { login, code, password } (identity #13): the email or phone a
// school invited, the 6-digit code from the invite, and a password. A new login chooses its
// password here; a login that already existed types its own. A 200 is the same body as /auth/me,
// with the school open, and the cookies are set.
export const acceptInvite = createAsyncThunk('publicAuth/acceptInvite', async ({ login, code, password }, { rejectWithValue }) => {
  try {
    return await api.post('/auth/accept-invite', { login, code, password })
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const forgotPassword = createAsyncThunk('publicAuth/forgotPassword', async ({ emailAddress }, { rejectWithValue }) => {
  try {
    return { emailAddress, ...(await api.post('/auth/forgot-password', { emailAddress })) }
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message, fieldErrors: err.fieldErrors })
  }
})

export const resetPassword = createAsyncThunk('publicAuth/resetPassword', async ({ login, code, newPassword }, { rejectWithValue }) => {
  try {
    return await api.post('/auth/reset-password', { login, code, newPassword })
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

const authSlice = createSlice({
  name: 'publicAuth',
  initialState: {
    signUp: { busy: false, done: null, error: null, fieldErrors: {} },
    verify: { busy: false, error: null, fieldErrors: {} },
    resend: { busy: false, message: null, ok: null },
    signIn: { busy: false, error: null, code: null, fieldErrors: {} },
    accept: { busy: false, error: null, code: null, fieldErrors: {} },
    // sentTo is the email once a reset code has gone out; the page moves to the code step on it.
    forgot: { busy: false, sentTo: null, message: null, fieldErrors: {} },
    reset: { busy: false, error: null, fieldErrors: {} },
    // Who is signed in, once verify-email (or later sign-in) has answered.
    me: null,
    meStatus: 'unknown', // 'unknown' | 'checking' | 'ready'
  },
  reducers: {
    // Back to the form from the "check your email" screen, or to clear an old refusal.
    resetSignUp(state) {
      state.signUp = { busy: false, done: null, error: null, fieldErrors: {} }
    },
    // "Change email" on the code step, or to clear an old refusal.
    resetForgot(state) {
      state.forgot = { busy: false, sentTo: null, message: null, fieldErrors: {} }
      state.reset = { busy: false, error: null, fieldErrors: {} }
      state.resend = { busy: false, message: null, ok: null }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(signUp.pending, (state) => {
        state.signUp.busy = true
        state.signUp.error = null
        state.signUp.fieldErrors = {}
      })
      .addCase(signUp.fulfilled, (state, action) => {
        state.signUp.busy = false
        state.signUp.done = action.payload
      })
      .addCase(signUp.rejected, (state, action) => {
        state.signUp.busy = false
        const refusal = action.payload
        // The general message only when no box is named.
        state.signUp.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.signUp.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not sign up.')
      })

      .addCase(verifyEmail.pending, (state) => {
        state.verify.busy = true
        state.verify.error = null
        state.verify.fieldErrors = {}
      })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        state.verify.busy = false
        state.me = action.payload
      })
      .addCase(verifyEmail.rejected, (state, action) => {
        state.verify.busy = false
        const refusal = action.payload
        state.verify.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.verify.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not confirm the code.')
      })

      .addCase(resendCode.pending, (state) => {
        state.resend.busy = true
        state.resend.message = null
        state.resend.ok = null
      })
      .addCase(resendCode.fulfilled, (state, action) => {
        state.resend.busy = false
        state.resend.ok = action.payload.codeSent
        state.resend.message = action.payload.nextStep
      })
      .addCase(resendCode.rejected, (state, action) => {
        state.resend.busy = false
        state.resend.ok = false
        // A 429 says how long to wait; that text is the whole point, so it is shown as is.
        state.resend.message = action.payload?.message || action.error?.message || 'Could not send a new code.'
      })

      .addCase(checkMe.pending, (state) => { state.meStatus = 'checking' })
      .addCase(checkMe.fulfilled, (state, action) => { state.me = action.payload; state.meStatus = 'ready' })
      .addCase(checkMe.rejected, (state) => { state.me = null; state.meStatus = 'ready' })
      .addCase(signOut.fulfilled, (state) => { state.me = null })

      .addCase(forgotPassword.pending, (state) => {
        state.forgot.busy = true
        state.forgot.message = null
        state.forgot.fieldErrors = {}
      })
      .addCase(forgotPassword.fulfilled, (state, action) => {
        state.forgot.busy = false
        state.forgot.message = action.payload.nextStep
        // No code went out (no active account with that email): stay on the email step and say so.
        state.forgot.sentTo = action.payload.codeSent ? action.payload.emailAddress : null
      })
      .addCase(forgotPassword.rejected, (state, action) => {
        state.forgot.busy = false
        const refusal = action.payload
        state.forgot.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.forgot.message = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not send the code.')
      })

      .addCase(resetPassword.pending, (state) => {
        state.reset.busy = true
        state.reset.error = null
        state.reset.fieldErrors = {}
      })
      .addCase(resetPassword.fulfilled, (state, action) => {
        state.reset.busy = false
        state.me = action.payload
      })
      .addCase(resetPassword.rejected, (state, action) => {
        state.reset.busy = false
        const refusal = action.payload
        state.reset.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.reset.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not set the new password.')
      })

      .addCase(signIn.pending, (state) => {
        state.signIn.busy = true
        state.signIn.error = null
        state.signIn.code = null
        state.signIn.fieldErrors = {}
      })
      .addCase(signIn.fulfilled, (state, action) => {
        state.signIn.busy = false
        state.me = action.payload
      })
      .addCase(signIn.rejected, (state, action) => {
        state.signIn.busy = false
        const refusal = action.payload
        state.signIn.code = refusal?.code || null
        state.signIn.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        state.signIn.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not sign in.')
      })

      .addCase(acceptInvite.pending, (state) => {
        state.accept = { busy: true, error: null, code: null, fieldErrors: {} }
      })
      .addCase(acceptInvite.fulfilled, (state, action) => {
        state.accept.busy = false
        state.me = action.payload
      })
      .addCase(acceptInvite.rejected, (state, action) => {
        state.accept.busy = false
        const refusal = action.payload
        state.accept.code = refusal?.code || null
        state.accept.fieldErrors = firstMessagePerField(refusal?.fieldErrors)
        // A weak password belongs under its own box, not above the button.
        if (refusal?.code === 'PASSWORD_TOO_WEAK') {
          state.accept.fieldErrors.password = refusal.message
        } else {
          state.accept.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not accept the invite.')
        }
      })
  },
})

export const { resetSignUp, resetForgot } = authSlice.actions
export const selectSignUp = (state) => state.auth.signUp
export const selectVerify = (state) => state.auth.verify
export const selectResend = (state) => state.auth.resend
export const selectSignIn = (state) => state.auth.signIn
export const selectAccept = (state) => state.auth.accept
export const selectForgot = (state) => state.auth.forgot
export const selectReset = (state) => state.auth.reset
export const selectMe = (state) => state.auth.me
export const selectMeStatus = (state) => state.auth.meStatus
export default authSlice.reducer
