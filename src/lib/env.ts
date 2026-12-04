export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
}

/** Without Supabase config the app runs in local demo mode. */
export const isDemoMode = !env.supabaseUrl || !env.supabaseKey
