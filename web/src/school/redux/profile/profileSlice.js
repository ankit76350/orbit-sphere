import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * The school itself: GET /schools/current (core), read from the sign-in cookie's school.
 *
 * status:  'idle'     nothing asked yet
 *          'loading'  in flight
 *          'ready'    `profile` is the SchoolProfileResponse
 *          'failed'   `error` says why
 */
export const loadProfile = createAsyncThunk('profile/load', async (_, { rejectWithValue }) => {
  try {
    return await api.get('/schools/current')
  } catch (err) {
    return rejectWithValue({ code: err.code, message: err.message })
  }
})

const schoolSlice = createSlice({
  name: 'profile',
  initialState: { profile: null, status: 'idle', error: null },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadProfile.pending, (state) => { state.status = 'loading'; state.error = null })
      .addCase(loadProfile.fulfilled, (state, action) => { state.status = 'ready'; state.profile = action.payload })
      .addCase(loadProfile.rejected, (state, action) => {
        state.status = 'failed'
        state.error = action.payload?.message || action.error?.message || 'Could not load the school.'
      })
  },
})

export const selectProfile = (state) => state.profile.profile
export const selectProfileStatus = (state) => state.profile.status
export const selectProfileError = (state) => state.profile.error

export default schoolSlice.reducer
