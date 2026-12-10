import { FunctionsClient } from '@supabase/functions-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// The app only calls Edge Functions, so ship that client alone instead of the
// full Supabase client (auth, realtime, storage and database).
export const functions = new FunctionsClient(`${supabaseUrl}/functions/v1`, {
  headers: {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
  },
})
