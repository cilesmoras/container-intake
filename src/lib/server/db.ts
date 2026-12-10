import "server-only"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

let client: SupabaseClient | null = null

/** Service-role client. Never import from client components. */
export function db(): SupabaseClient {
  if (client) return client
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set")
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

/** Columns sent to the browser for the work list (excludes the bulky raw row). */
export const ITEM_COLUMNS =
  "id,container_id,seq,supplier_sku,description,pack_text,pcs_per_case,qty_cases,case_cost,is_added,note,status,claimed_by,claimed_at,item_code,cost_pc,retail_pc,wholesale_case,done_by,done_at,updated_at"
