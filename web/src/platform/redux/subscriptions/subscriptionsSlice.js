import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { api } from '../../lib/api.js'

/**
 * One school's subscription (plans #27): GET /platform/schools/{schoolId}/subscription, kept by
 * school id. Opening the same school again within FRESH_FOR shows the kept answer and asks
 * nothing; only Refresh or Try again forces a call.
 *
 * A school with no subscription is a 404 SUBSCRIPTION_NOT_FOUND, kept as `errorCode` so the page
 * can say "no subscription yet" rather than show an error.
 */

const FRESH_FOR = 5 * 60 * 1000
const KEEP_AT_MOST = 20

const isFresh = (kept) => Boolean(kept) && Date.now() - kept.at < FRESH_FOR

export const loadSubscription = createAsyncThunk(
  'platformSubscriptions/loadOne',
  async ({ schoolId }, { rejectWithValue }) => {
    try {
      return { schoolId, data: await api.get(`/platform/schools/${encodeURIComponent(schoolId)}/subscription`) }
    } catch (err) {
      return rejectWithValue({ code: err.code, message: err.message })
    }
  },
  {
    condition: ({ schoolId, force }, { getState }) => {
      const s = getState().subscriptions
      if (s.one.status === 'loading' && s.one.schoolId === schoolId) return false
      if (!force && isFresh(s.keptOne[schoolId])) return false
      return true
    },
  },
)

const subscriptionsSlice = createSlice({
  name: 'platformSubscriptions',
  initialState: {
    one: { schoolId: null, status: 'idle', error: null, errorCode: null },
    keptOne: {},
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadSubscription.pending, (state, action) => {
        state.one = { schoolId: action.meta.arg.schoolId, status: 'loading', error: null, errorCode: null }
      })
      .addCase(loadSubscription.fulfilled, (state, action) => {
        const { schoolId, data } = action.payload
        state.keptOne[schoolId] = { data, at: Date.now() }
        const ids = Object.keys(state.keptOne)
        if (ids.length > KEEP_AT_MOST) delete state.keptOne[ids[0]]
        if (state.one.schoolId === schoolId) state.one.status = 'ready'
      })
      .addCase(loadSubscription.rejected, (state, action) => {
        if (state.one.schoolId !== action.meta.arg.schoolId) return
        state.one.status = 'failed'
        state.one.errorCode = action.payload?.code ?? null
        state.one.error = action.payload?.message || action.error?.message || 'Could not load the subscription.'
      })
  },
})

export const selectSubscriptionOne = (state) => state.subscriptions.one
export const selectSubscription = (schoolId) => (state) => state.subscriptions.keptOne[schoolId]?.data ?? null

export default subscriptionsSlice.reducer
