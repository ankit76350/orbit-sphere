import { configureStore } from '@reduxjs/toolkit'
import authReducer from './auth/authSlice.js'

/** The platform area's own store. Each area has one; nothing is shared between them. */
export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
})
