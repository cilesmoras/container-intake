export type ItemStatus = "pending" | "in_progress" | "done"

export type Item = {
  id: string
  container_id: string
  seq: number
  supplier_sku: string | null
  description: string
  pack_text: string | null
  pcs_per_case: number
  qty_cases: number | null
  case_cost: number
  is_added: boolean
  note: string | null
  status: ItemStatus
  claimed_by: string | null
  claimed_at: string | null
  item_code: string | null
  cost_pc: number | null
  retail_pc: number | null
  wholesale_case: number | null
  done_by: string | null
  done_at: string | null
  updated_at: string
}

export type Settings = { retail_factor: number; wholesale_factor: number; claim_timeout_min: number }

export type UserLite = { id: string; name: string; is_admin?: boolean; active?: boolean }

export type ContainerSummary = {
  id: string
  name: string
  source_filename: string | null
  created_at: string
  archived: boolean
  total: number
  done: number
}

export type ItemsResponse = {
  now: string
  items: Item[]
  settings: Settings
  users: UserLite[]
  /** supplier_sku → previously used item code (only on full load). */
  suggestions?: Record<string, { item_code: string; last_retail_pc: number | null; last_wholesale_case: number | null }>
  container?: { id: string; name: string }
}
