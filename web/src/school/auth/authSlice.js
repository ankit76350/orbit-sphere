import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../lib/api.js'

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
 * Signing in itself happens in the public area (/sign-in); this slice only asks the cookie who
 * it belongs to, and clears it on sign out.
 */

// Asked once when the school area opens. A refusal just means nobody is signed in.
export const checkMe = createAsyncThunk('schoolAuth/checkMe', async () => {
  try {
    return await api.get('/auth/me')
  } catch {
    return null
  }
})

export const signOut = createAsyncThunk('schoolAuth/signOut', async () => {
  try { await api.post('/auth/sign-out') } catch { /* the cookie is gone either way */ }
  return null
})

const authSlice = createSlice({
  name: 'schoolAuth',
  initialState: { me: null, status: 'unknown' },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(checkMe.pending, (state) => { state.status = 'checking' })
      .addCase(checkMe.fulfilled, (state, action) => { state.me = action.payload; state.status = 'ready' })
      .addCase(checkMe.rejected, (state) => { state.me = null; state.status = 'ready' })

      .addCase(signOut.fulfilled, (state) => { state.me = null })
  },
})

export const selectMe = (state) => state.auth.me
export const selectAuthStatus = (state) => state.auth.status

export default authSlice.reducer
