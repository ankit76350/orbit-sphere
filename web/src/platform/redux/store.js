import { configureStore } from '@reduxjs/toolkit'
import authReducer from './auth/authSlice.js'
import schoolsReducer from './schools/schoolsSlice.js'
import plansReducer from './plans/plansSlice.js'
import subscriptionsReducer from './subscriptions/subscriptionsSlice.js'
import usersReducer from './users/usersSlice.js'

/** The platform area's own store. Each area has one; nothing is shared between them. */
export const store = configureStore({
  reducer: {
    auth: authReducer,
    schools: schoolsReducer,
    plans: plansReducer,
    subscriptions: subscriptionsReducer,
    users: usersReducer,
  },
})
