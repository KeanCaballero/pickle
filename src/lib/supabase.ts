/**
 * The one Supabase client. Only exists in live mode; demo mode never loads a
 * key and never talks to a server. Uses the publishable key only — the
 * service-role key lives exclusively in Edge Function secrets.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isDemoMode } from './env'

export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(env.supabaseUrl!, env.supabaseKey!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pickle.auth' },
    })

/** Hidden login address for a player id. Must match supabase/functions/_shared/http.ts. */
export const hiddenEmail = (playerId: string) => `${playerId}@pickle.invalid`
