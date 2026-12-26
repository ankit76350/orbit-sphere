import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../lib/api.js'

/**
 * Signing up and signing in, for the public pages.
 *
 * signUp:  POST /auth/sign-up with { fullName, emailAddress, phoneCountryCode, phoneNumber, password }.
 *          201 means a 6-digit code was emailed; the account cannot sign in until it is entered.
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

const authSlice = createSlice({
  name: 'publicAuth',
  initialState: {
    signUp: { busy: false, done: null, error: null, fieldErrors: {} },
  },
  reducers: {
    // Back to the form from the "check your email" screen, or to clear an old refusal.
    resetSignUp(state) {
      state.signUp = { busy: false, done: null, error: null, fieldErrors: {} }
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
        // One message per box, the first the backend gave; the general message only when no box is named.
        state.signUp.fieldErrors = Object.fromEntries(
          Object.entries(refusal?.fieldErrors || {}).map(([field, messages]) => [field, [].concat(messages)[0]]),
        )
        state.signUp.error = refusal?.fieldErrors ? null : (refusal?.message || action.error?.message || 'Could not sign up.')
      })
  },
})

export const { resetSignUp } = authSlice.actions
export const selectSignUp = (state) => state.auth.signUp
export default authSlice.reducer
