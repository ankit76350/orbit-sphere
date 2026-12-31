import { configureStore } from '@reduxjs/toolkit'
import authReducer from './auth/authSlice.js'
import profileReducer from './profile/profileSlice.js'
import accessReducer from './access/accessSlice.js'

/** The school area's own store. Each area has one; nothing is shared between them. */
export const store = configureStore({
  reducer: {
    auth: authReducer,
    profile: profileReducer,
    access: accessReducer,
  },
})
