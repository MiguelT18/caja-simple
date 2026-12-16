
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "affiliates": {
                  Row: {
                    "active": boolean,"code": string,"created_at": string,"id": string,"payout_details": string | null,"payout_qr_path": string | null,"payout_qr_updated_at": string | null,"rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"created_at"?: string,"id": string,"payout_details"?: string | null,"payout_qr_path"?: string | null,"payout_qr_updated_at"?: string | null,"rate"?: number
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"created_at"?: string,"id"?: string,"payout_details"?: string | null,"payout_qr_path"?: string | null,"payout_qr_updated_at"?: string | null,"rate"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "affiliates_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_releases": {
                  Row: {
                    "announced_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announced_at"?: string,"version": string
                  }
                  Update: {
                    "announced_at"?: string,"version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"billing_settings": {
                  Row: {
                    "bank_details": string | null,"card_note": string,"charge_days": number,"founder_active": boolean,"founder_discount": number,"founder_months": number,"founder_slots": number,"id": boolean,"qr_image_url": string | null,"referral_bonus_by_plan": NonNullable<Json>,"referral_bonus_stages": NonNullable<Json>,"referral_founder_factor": number,"referral_founder_slots": number,"referral_free_months": number,"referral_hold_days": number,"referral_months": number,"referral_payout_min_bs": number,"referral_setup_bs": number,"referral_trial_days": number,"tax_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_details"?: string | null,"card_note"?: string,"charge_days"?: number,"founder_active"?: boolean,"founder_discount"?: number,"founder_months"?: number,"founder_slots"?: number,"id"?: boolean,"qr_image_url"?: string | null,"referral_bonus_by_plan"?: NonNullable<Json>,"referral_bonus_stages"?: NonNullable<Json>,"referral_founder_factor"?: number,"referral_founder_slots"?: number,"referral_free_months"?: number,"referral_hold_days"?: number,"referral_months"?: number,"referral_payout_min_bs"?: number,"referral_setup_bs"?: number,"referral_trial_days"?: number,"tax_rate"?: number
                  }
                  Update: {
                    "bank_details"?: string | null,"card_note"?: string,"charge_days"?: number,"founder_active"?: boolean,"founder_discount"?: number,"founder_months"?: number,"founder_slots"?: number,"id"?: boolean,"qr_image_url"?: string | null,"referral_bonus_by_plan"?: NonNullable<Json>,"referral_bonus_stages"?: NonNullable<Json>,"referral_founder_factor"?: number,"referral_founder_slots"?: number,"referral_free_months"?: number,"referral_hold_days"?: number,"referral_months"?: number,"referral_payout_min_bs"?: number,"referral_setup_bs"?: number,"referral_trial_days"?: number,"tax_rate"?: number
                  }
                  Relationships: [
                    
                  ]
                },"branch_closures": {
                  Row: {
                    "branch_id": string,"created_at": string,"day": string,"end_time": string | null,"id": string,"note": string | null,"shift_ids": (string)[] | null,"start_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"day": string,"end_time"?: string | null,"id"?: string,"note"?: string | null,"shift_ids"?: (string)[] | null,"start_time"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"day"?: string,"end_time"?: string | null,"id"?: string,"note"?: string | null,"shift_ids"?: (string)[] | null,"start_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "branch_closures_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"branch_hours": {
                  Row: {
                    "branch_id": string,"close_time": string | null,"dow": number,"open_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"close_time"?: string | null,"dow": number,"open_time"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"close_time"?: string | null,"dow"?: number,"open_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "branch_hours_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "address": string,"business_id": string,"created_at": string,"id": string,"image_path": string | null,"kitchen_alert_min": number,"name": string,"sin_branch_code": number | null,"sin_pos_code": number | null,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"business_id": string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"kitchen_alert_min"?: number,"name": string,"sin_branch_code"?: number | null,"sin_pos_code"?: number | null,"slug": string
                  }
                  Update: {
                    "address"?: string,"business_id"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"kitchen_alert_min"?: number,"name"?: string,"sin_branch_code"?: number | null,"sin_pos_code"?: number | null,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"business_ai_ideas": {
                  Row: {
                    "business_id": string,"created_at": string,"created_by": string | null,"id": string,"ideas": NonNullable<Json>,"model": string,"period": string,"steps": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"ideas": NonNullable<Json>,"model": string,"period": string,"steps"?: NonNullable<Json>
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"ideas"?: NonNullable<Json>,"model"?: string,"period"?: string,"steps"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_ai_ideas_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "business_ai_ideas_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "assistant_until": string | null,"color": string,"created_at": string,"description": string | null,"founder_since": string | null,"id": string,"image_path": string | null,"invoicing_mode": string | null,"kind": Database["public"]['Enums']["business_kind"],"legal_name": string | null,"listed": boolean,"name": string,"owner_id": string,"pay_qr_path": string | null,"plan": Database["public"]['Enums']["plan"],"plan_until": string | null,"product_form": NonNullable<Json>,"public_menu": boolean,"referral_free_month_at": string | null,"referral_no_bonus": boolean,"referral_setup_at": string | null,"referred_by": string | null,"slug": string,"tax_id": string | null,"trial": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "assistant_until"?: string | null,"color"?: string,"created_at"?: string,"description"?: string | null,"founder_since"?: string | null,"id"?: string,"image_path"?: string | null,"invoicing_mode"?: string | null,"kind"?: Database["public"]['Enums']["business_kind"],"legal_name"?: string | null,"listed"?: boolean,"name": string,"owner_id"?: string,"pay_qr_path"?: string | null,"plan"?: Database["public"]['Enums']["plan"],"plan_until"?: string | null,"product_form"?: NonNullable<Json>,"public_menu"?: boolean,"referral_free_month_at"?: string | null,"referral_no_bonus"?: boolean,"referral_setup_at"?: string | null,"referred_by"?: string | null,"slug": string,"tax_id"?: string | null,"trial"?: boolean
                  }
                  Update: {
                    "assistant_until"?: string | null,"color"?: string,"created_at"?: string,"description"?: string | null,"founder_since"?: string | null,"id"?: string,"image_path"?: string | null,"invoicing_mode"?: string | null,"kind"?: Database["public"]['Enums']["business_kind"],"legal_name"?: string | null,"listed"?: boolean,"name"?: string,"owner_id"?: string,"pay_qr_path"?: string | null,"plan"?: Database["public"]['Enums']["plan"],"plan_until"?: string | null,"product_form"?: NonNullable<Json>,"public_menu"?: boolean,"referral_free_month_at"?: string | null,"referral_no_bonus"?: boolean,"referral_setup_at"?: string | null,"referred_by"?: string | null,"slug"?: string,"tax_id"?: string | null,"trial"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "businesses_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "businesses_referred_by_fkey"
      columns: ["referred_by"]
isOneToOne: false
      referencedRelation: "affiliates"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_withdrawals": {
                  Row: {
                    "amount": number,"branch_id": string,"business_date": string,"id": string,"note": string | null,"occurred_at": string,"recorded_by": string | null,"shift_id": string,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"business_date"?: string,"id": string,"note"?: string | null,"occurred_at"?: string,"recorded_by"?: string | null,"shift_id": string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"business_date"?: string,"id"?: string,"note"?: string | null,"occurred_at"?: string,"recorded_by"?: string | null,"shift_id"?: string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_withdrawals_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_withdrawals_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_withdrawals_shift_id_branch_id_fkey"
      columns: ["shift_id","branch_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","branch_id"]
    },{
      foreignKeyName: "cash_withdrawals_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "business_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"dining_tables": {
                  Row: {
                    "active": boolean,"branch_id": string,"business_id": string,"call_kind": string | null,"called_at": string | null,"created_at": string,"id": string,"name": string,"public_token": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"branch_id": string,"business_id": string,"call_kind"?: string | null,"called_at"?: string | null,"created_at"?: string,"id"?: string,"name": string,"public_token"?: string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"branch_id"?: string,"business_id"?: string,"call_kind"?: string | null,"called_at"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"public_token"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dining_tables_branch_id_business_id_fkey"
      columns: ["branch_id","business_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"dish_portions": {
                  Row: {
                    "branch_id": string,"day": string,"product_id": string,"total": number,"used": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"day": string,"product_id": string,"total": number,"used"?: number
                  }
                  Update: {
                    "branch_id"?: string,"day"?: string,"product_id"?: string,"total"?: number,"used"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dish_portions_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dish_portions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"employees": {
                  Row: {
                    "branch_id": string,"business_id": string,"created_at": string,"email": string,"handles_cash": boolean,"id": string,"job_title": string,"open_early_min": number,"open_late_min": number,"person_id": string | null,"shift_ids": (string)[],"status": Database["public"]['Enums']["employee_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_id": string,"created_at"?: string,"email": string,"handles_cash"?: boolean,"id"?: string,"job_title"?: string,"open_early_min"?: number,"open_late_min"?: number,"person_id"?: string | null,"shift_ids"?: (string)[],"status"?: Database["public"]['Enums']["employee_status"]
                  }
                  Update: {
                    "branch_id"?: string,"business_id"?: string,"created_at"?: string,"email"?: string,"handles_cash"?: boolean,"id"?: string,"job_title"?: string,"open_early_min"?: number,"open_late_min"?: number,"person_id"?: string | null,"shift_ids"?: (string)[],"status"?: Database["public"]['Enums']["employee_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_branch_id_business_id_fkey"
      columns: ["branch_id","business_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "employees_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exchange_rates": {
                  Row: {
                    "date": string,"fetched_at": string,"source": string,"usd_bob": number
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"fetched_at"?: string,"source": string,"usd_bob": number
                  }
                  Update: {
                    "date"?: string,"fetched_at"?: string,"source"?: string,"usd_bob"?: number
                  }
                  Relationships: [
                    
                  ]
                },"expense_categories": {
                  Row: {
                    "approved": boolean,"business_id": string,"created_at": string,"created_by": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved"?: boolean,"business_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "approved"?: boolean,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"branch_id": string,"business_date": string,"category": string,"concept": string,"id": string,"occurred_at": string,"owed_on": string | null,"recorded_by": string | null,"shift_id": string,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"business_date"?: string,"category": string,"concept": string,"id"?: string,"occurred_at"?: string,"owed_on"?: string | null,"recorded_by"?: string | null,"shift_id": string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"business_date"?: string,"category"?: string,"concept"?: string,"id"?: string,"occurred_at"?: string,"owed_on"?: string | null,"recorded_by"?: string | null,"shift_id"?: string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_shift_id_branch_id_fkey"
      columns: ["shift_id","branch_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","branch_id"]
    },{
      foreignKeyName: "expenses_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"extra_shift_requests": {
                  Row: {
                    "branch_id": string,"close_id": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"expires_at": string,"id": string,"reason": string | null,"requested_by": string | null,"shift_id": string,"status": Database["public"]['Enums']["reopen_status"],"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"close_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"expires_at"?: string,"id"?: string,"reason"?: string | null,"requested_by"?: string | null,"shift_id": string,"status"?: Database["public"]['Enums']["reopen_status"],"used_at"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"close_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"expires_at"?: string,"id"?: string,"reason"?: string | null,"requested_by"?: string | null,"shift_id"?: string,"status"?: Database["public"]['Enums']["reopen_status"],"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "extra_shift_requests_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "extra_shift_requests_close_id_fkey"
      columns: ["close_id"]
isOneToOne: false
      referencedRelation: "shift_closes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "extra_shift_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "extra_shift_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "extra_shift_requests_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "created_at": string,"id": string,"images": (string)[],"kind": string,"message": string,"page": string | null,"person_id": string | null,"problem_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"images"?: (string)[],"kind": string,"message": string,"page"?: string | null,"person_id"?: string | null,"problem_type"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"images"?: (string)[],"kind"?: string,"message"?: string,"page"?: string | null,"person_id"?: string | null,"problem_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fixed_expense_change_votes": {
                  Row: {
                    "accepted": boolean,"change_id": string,"decided_at": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted": boolean,"change_id": string,"decided_at"?: string,"person_id": string
                  }
                  Update: {
                    "accepted"?: boolean,"change_id"?: string,"decided_at"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fixed_expense_change_votes_change_id_fkey"
      columns: ["change_id"]
isOneToOne: false
      referencedRelation: "fixed_expense_changes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fixed_expense_change_votes_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fixed_expense_changes": {
                  Row: {
                    "approvers": (string)[],"before": NonNullable<Json>,"branch_id": string,"changes": NonNullable<Json>,"created_at": string,"decided_at": string | null,"fixed_expense_id": string,"id": string,"proposed_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approvers": (string)[],"before": NonNullable<Json>,"branch_id": string,"changes": NonNullable<Json>,"created_at"?: string,"decided_at"?: string | null,"fixed_expense_id": string,"id"?: string,"proposed_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "approvers"?: (string)[],"before"?: NonNullable<Json>,"branch_id"?: string,"changes"?: NonNullable<Json>,"created_at"?: string,"decided_at"?: string | null,"fixed_expense_id"?: string,"id"?: string,"proposed_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fixed_expense_changes_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fixed_expense_changes_fixed_expense_id_fkey"
      columns: ["fixed_expense_id"]
isOneToOne: false
      referencedRelation: "fixed_expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fixed_expense_changes_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fixed_expenses": {
                  Row: {
                    "amount": number,"archived_at": string | null,"branch_id": string,"category": string,"concept": string,"created_at": string,"employee_id": string | null,"frequency": Database["public"]['Enums']["expense_frequency"],"grace_days": number | null,"id": string,"payer": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"archived_at"?: string | null,"branch_id": string,"category": string,"concept": string,"created_at"?: string,"employee_id"?: string | null,"frequency": Database["public"]['Enums']["expense_frequency"],"grace_days"?: number | null,"id"?: string,"payer"?: string,"starts_on": string
                  }
                  Update: {
                    "amount"?: number,"archived_at"?: string | null,"branch_id"?: string,"category"?: string,"concept"?: string,"created_at"?: string,"employee_id"?: string | null,"frequency"?: Database["public"]['Enums']["expense_frequency"],"grace_days"?: number | null,"id"?: string,"payer"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fixed_expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fixed_expenses_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory": {
                  Row: {
                    "branch_id": string,"business_id": string,"min_stock": number | null,"price": number | null,"product_id": string,"stock": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_id": string,"min_stock"?: number | null,"price"?: number | null,"product_id": string,"stock"?: number | null
                  }
                  Update: {
                    "branch_id"?: string,"business_id"?: string,"min_stock"?: number | null,"price"?: number | null,"product_id"?: string,"stock"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_branch_id_business_id_fkey"
      columns: ["branch_id","business_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "inventory_product_id_business_id_fkey"
      columns: ["product_id","business_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"join_requests": {
                  Row: {
                    "branch_id": string | null,"business_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"message": string | null,"person_email": string,"person_id": string,"person_name": string,"status": Database["public"]['Enums']["join_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"business_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"person_email": string,"person_id"?: string,"person_name": string,"status"?: Database["public"]['Enums']["join_status"]
                  }
                  Update: {
                    "branch_id"?: string | null,"business_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"message"?: string | null,"person_email"?: string,"person_id"?: string,"person_name"?: string,"status"?: Database["public"]['Enums']["join_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "join_requests_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "business_id": string | null,"created_at": string,"data": NonNullable<Json>,"dismissed_at": string | null,"employee_id": string | null,"extra_request_id": string | null,"id": string,"join_request_id": string | null,"kind": Database["public"]['Enums']["notification_kind"],"read_at": string | null,"reopen_request_id": string | null,"search": string | null,"starred_at": string | null,"stock_delivery_id": string | null,"stock_request_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dismissed_at"?: string | null,"employee_id"?: string | null,"extra_request_id"?: string | null,"id"?: string,"join_request_id"?: string | null,"kind": Database["public"]['Enums']["notification_kind"],"read_at"?: string | null,"reopen_request_id"?: string | null,"search"?: never,"starred_at"?: string | null,"stock_delivery_id"?: string | null,"stock_request_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "business_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dismissed_at"?: string | null,"employee_id"?: string | null,"extra_request_id"?: string | null,"id"?: string,"join_request_id"?: string | null,"kind"?: Database["public"]['Enums']["notification_kind"],"read_at"?: string | null,"reopen_request_id"?: string | null,"search"?: never,"starred_at"?: string | null,"stock_delivery_id"?: string | null,"stock_request_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_extra_request_id_fkey"
      columns: ["extra_request_id"]
isOneToOne: false
      referencedRelation: "extra_shift_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_join_request_id_fkey"
      columns: ["join_request_id"]
isOneToOne: false
      referencedRelation: "join_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_reopen_request_id_fkey"
      columns: ["reopen_request_id"]
isOneToOne: false
      referencedRelation: "reopen_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_stock_delivery_id_fkey"
      columns: ["stock_delivery_id"]
isOneToOne: false
      referencedRelation: "stock_deliveries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_stock_request_id_fkey"
      columns: ["stock_request_id"]
isOneToOne: false
      referencedRelation: "stock_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_deposits": {
                  Row: {
                    "amount": number,"branch_id": string,"business_date": string,"id": string,"kind": string,"occurred_at": string,"order_id": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"recorded_by": string | null,"shift_id": string | null,"to_owner": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"business_date": string,"id": string,"kind": string,"occurred_at"?: string,"order_id"?: string | null,"payment_method": Database["public"]['Enums']["payment_method"],"recorded_by"?: string | null,"shift_id"?: string | null,"to_owner"?: boolean
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"business_date"?: string,"id"?: string,"kind"?: string,"occurred_at"?: string,"order_id"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"recorded_by"?: string | null,"shift_id"?: string | null,"to_owner"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_deposits_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_deposits_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_deposits_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_deposits_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor_id": string | null,"branch_id": string,"created_at": string,"data": NonNullable<Json>,"id": number,"item_id": string | null,"order_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"branch_id": string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"item_id"?: string | null,"order_id": string,"type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"branch_id"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: never,"item_id"?: string | null,"order_id"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "branch_id": string,"created_at": string,"delivered_at": string | null,"id": string,"name": string,"note": string | null,"order_id": string,"product_id": string | null,"qty": number,"ticket_id": string | null,"unit_price": number,"void_reason": string | null,"void_requested_at": string | null,"void_requested_by": string | null,"voided_at": string | null,"voided_by": string | null,"waste": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"name": string,"note"?: string | null,"order_id": string,"product_id"?: string | null,"qty": number,"ticket_id"?: string | null,"unit_price": number,"void_reason"?: string | null,"void_requested_at"?: string | null,"void_requested_by"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"waste"?: boolean
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"name"?: string,"note"?: string | null,"order_id"?: string,"product_id"?: string | null,"qty"?: number,"ticket_id"?: string | null,"unit_price"?: number,"void_reason"?: string | null,"void_requested_at"?: string | null,"void_requested_by"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"waste"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "order_tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_void_requested_by_fkey"
      columns: ["void_requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_tables": {
                  Row: {
                    "branch_id": string,"order_id": string,"table_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"order_id": string,"table_id": string
                  }
                  Update: {
                    "branch_id"?: string,"order_id"?: string,"table_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_tables_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tables_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tables_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "dining_tables"
      referencedColumns: ["id"]
    }
                  ]
                },"order_tasks": {
                  Row: {
                    "branch_id": string,"created_at": string,"id": string,"item_id": string,"name": string,"qty": number,"ready_at": string | null,"station_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"id"?: string,"item_id": string,"name": string,"qty": number,"ready_at"?: string | null,"station_id": string,"status"?: string
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"id"?: string,"item_id"?: string,"name"?: string,"qty"?: number,"ready_at"?: string | null,"station_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_tasks_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tasks_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tasks_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"order_tickets": {
                  Row: {
                    "branch_id": string,"id": string,"number": number,"order_id": string,"sent_at": string,"sent_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"id": string,"number": number,"order_id": string,"sent_at"?: string,"sent_by"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"id"?: string,"number"?: number,"order_id"?: string,"sent_at"?: string,"sent_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_tickets_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tickets_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_tickets_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "bill_requested_at": string | null,"branch_id": string,"business_day": string | null,"claims_paid_at": string | null,"closed_at": string | null,"created_at": string,"created_by": string | null,"delivery": string | null,"due_on": string | null,"guests": number | null,"id": string,"items": NonNullable<Json>,"kind": string,"label": string,"phone": string | null,"sale_id": string | null,"status": string | null,"table_id": string | null,"void_reason": string | null,"waiter_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_requested_at"?: string | null,"branch_id": string,"business_day"?: string | null,"claims_paid_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery"?: string | null,"due_on"?: string | null,"guests"?: number | null,"id"?: string,"items"?: NonNullable<Json>,"kind"?: string,"label": string,"phone"?: string | null,"sale_id"?: string | null,"status"?: string | null,"table_id"?: string | null,"void_reason"?: string | null,"waiter_id"?: string | null
                  }
                  Update: {
                    "bill_requested_at"?: string | null,"branch_id"?: string,"business_day"?: string | null,"claims_paid_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery"?: string | null,"due_on"?: string | null,"guests"?: number | null,"id"?: string,"items"?: NonNullable<Json>,"kind"?: string,"label"?: string,"phone"?: string | null,"sale_id"?: string | null,"status"?: string | null,"table_id"?: string | null,"void_reason"?: string | null,"waiter_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: true
      referencedRelation: "sale_totals"
      referencedColumns: ["sale_id"]
    },{
      foreignKeyName: "orders_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: true
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "dining_tables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_waiter_id_fkey"
      columns: ["waiter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"overtime": {
                  Row: {
                    "branch_id": string,"business_date": string,"business_id": string,"close_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"minutes": number,"note": string | null,"person_id": string | null,"status": Database["public"]['Enums']["overtime_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_date": string,"business_id": string,"close_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"minutes": number,"note"?: string | null,"person_id"?: string | null,"status"?: Database["public"]['Enums']["overtime_status"]
                  }
                  Update: {
                    "branch_id"?: string,"business_date"?: string,"business_id"?: string,"close_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"minutes"?: number,"note"?: string | null,"person_id"?: string | null,"status"?: Database["public"]['Enums']["overtime_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "overtime_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_close_id_fkey"
      columns: ["close_id"]
isOneToOne: true
      referencedRelation: "shift_closes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pending_expenses": {
                  Row: {
                    "amount": number,"branch_id": string,"canceled_at": string | null,"canceled_by": string | null,"category": string,"concept": string,"created_at": string,"created_by": string | null,"due_on": string | null,"employee_id": string | null,"fixed_expense_id": string | null,"id": string,"owed_on": string,"payer": string,"reimbursement": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"canceled_at"?: string | null,"canceled_by"?: string | null,"category": string,"concept": string,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"employee_id"?: string | null,"fixed_expense_id"?: string | null,"id"?: string,"owed_on"?: string,"payer"?: string,"reimbursement"?: boolean
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"canceled_at"?: string | null,"canceled_by"?: string | null,"category"?: string,"concept"?: string,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"employee_id"?: string | null,"fixed_expense_id"?: string | null,"id"?: string,"owed_on"?: string,"payer"?: string,"reimbursement"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "pending_expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_canceled_by_fkey"
      columns: ["canceled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_fixed_expense_id_fkey"
      columns: ["fixed_expense_id"]
isOneToOne: false
      referencedRelation: "fixed_expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"pending_payments": {
                  Row: {
                    "amount": number,"branch_id": string,"expense_id": string | null,"id": string,"paid_at": string,"paid_by": string | null,"pending_id": string,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"expense_id"?: string | null,"id": string,"paid_at"?: string,"paid_by"?: string | null,"pending_id": string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"expense_id"?: string | null,"id"?: string,"paid_at"?: string,"paid_by"?: string | null,"pending_id"?: string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pending_payments_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_payments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: true
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_payments_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_payments_pending_id_fkey"
      columns: ["pending_id"]
isOneToOne: false
      referencedRelation: "pending_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_payments_pending_id_fkey"
      columns: ["pending_id"]
isOneToOne: false
      referencedRelation: "pending_expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_payments_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_charges": {
                  Row: {
                    "amount_bs": number,"business_id": string,"created_at": string,"created_by": string | null,"discount": number,"discount_months": number | null,"discount_reason": string | null,"expires_at": string,"extra_branches": number,"id": string,"method": Database["public"]['Enums']["charge_method"],"paid_at": string | null,"period": Database["public"]['Enums']["plan_period"],"plan": Database["public"]['Enums']["plan"],"rate": number,"rate_date": string,"tax_rate": number,"usd": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_bs": number,"business_id": string,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"discount_months"?: number | null,"discount_reason"?: string | null,"expires_at": string,"extra_branches"?: number,"id"?: string,"method": Database["public"]['Enums']["charge_method"],"paid_at"?: string | null,"period": Database["public"]['Enums']["plan_period"],"plan": Database["public"]['Enums']["plan"],"rate": number,"rate_date": string,"tax_rate": number,"usd": number
                  }
                  Update: {
                    "amount_bs"?: number,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"discount_months"?: number | null,"discount_reason"?: string | null,"expires_at"?: string,"extra_branches"?: number,"id"?: string,"method"?: Database["public"]['Enums']["charge_method"],"paid_at"?: string | null,"period"?: Database["public"]['Enums']["plan_period"],"plan"?: Database["public"]['Enums']["plan"],"rate"?: number,"rate_date"?: string,"tax_rate"?: number,"usd"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_charges_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_charges_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"product_components": {
                  Row: {
                    "business_id": string,"combo_id": string,"component_id": string,"qty": number
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"combo_id": string,"component_id": string,"qty": number
                  }
                  Update: {
                    "business_id"?: string,"combo_id"?: string,"component_id"?: string,"qty"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_components_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_components_combo_id_business_id_fkey"
      columns: ["combo_id","business_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "product_components_component_id_business_id_fkey"
      columns: ["component_id","business_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "attributes": NonNullable<Json>,"barcode": string | null,"business_id": string,"category_id": string | null,"created_at": string,"description": string | null,"extra_category_ids": (string)[],"id": string,"image_path": string | null,"name": string,"sin_activity_code": string | null,"sin_product_code": string | null,"sin_unit_code": number | null,"station_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"barcode"?: string | null,"business_id": string,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"extra_category_ids"?: (string)[],"id"?: string,"image_path"?: string | null,"name": string,"sin_activity_code"?: string | null,"sin_product_code"?: string | null,"sin_unit_code"?: number | null,"station_id"?: string | null
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"barcode"?: string | null,"business_id"?: string,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"extra_category_ids"?: (string)[],"id"?: string,"image_path"?: string | null,"name"?: string,"sin_activity_code"?: string | null,"sin_product_code"?: string | null,"sin_unit_code"?: number | null,"station_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_business_id_fkey"
      columns: ["category_id","business_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "products_station_id_business_id_fkey"
      columns: ["station_id","business_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string,"first_name": string,"id": string,"last_name": string,"referred_by": string | null,"time_format": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email": string,"first_name"?: string,"id": string,"last_name"?: string,"referred_by"?: string | null,"time_format"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string,"first_name"?: string,"id"?: string,"last_name"?: string,"referred_by"?: string | null,"time_format"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_referred_by_fkey"
      columns: ["referred_by"]
isOneToOne: false
      referencedRelation: "affiliates"
      referencedColumns: ["id"]
    }
                  ]
                },"promotion_products": {
                  Row: {
                    "business_id": string,"product_id": string,"promotion_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"product_id": string,"promotion_id": string
                  }
                  Update: {
                    "business_id"?: string,"product_id"?: string,"promotion_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "promotion_products_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotion_products_product_id_business_id_fkey"
      columns: ["product_id","business_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "promotion_products_promotion_id_business_id_fkey"
      columns: ["promotion_id","business_id"]
isOneToOne: false
      referencedRelation: "promotions"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"promotions": {
                  Row: {
                    "active": boolean,"branch_ids": (string)[] | null,"business_id": string,"buy": number | null,"created_at": string,"ends_on": string | null,"id": string,"kind": Database["public"]['Enums']["promo_kind"],"name": string,"pay": number | null,"percent": number | null,"price": number | null,"starts_on": string | null,"weekdays": (number)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"branch_ids"?: (string)[] | null,"business_id": string,"buy"?: number | null,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["promo_kind"],"name": string,"pay"?: number | null,"percent"?: number | null,"price"?: number | null,"starts_on"?: string | null,"weekdays"?: (number)[] | null
                  }
                  Update: {
                    "active"?: boolean,"branch_ids"?: (string)[] | null,"business_id"?: string,"buy"?: number | null,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["promo_kind"],"name"?: string,"pay"?: number | null,"percent"?: number | null,"price"?: number | null,"starts_on"?: string | null,"weekdays"?: (number)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "promotions_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_commissions": {
                  Row: {
                    "affiliate_id": string,"amount_bs": number,"business_id": string | null,"business_name": string,"charge_bs": number,"charge_id": string | null,"created_at": string,"id": string,"kind": string,"months": number | null,"paid_out_at": string | null,"payable_at": string,"payout_ref": string | null,"rate": number | null,"stage": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "affiliate_id": string,"amount_bs": number,"business_id"?: string | null,"business_name": string,"charge_bs": number,"charge_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"months"?: number | null,"paid_out_at"?: string | null,"payable_at": string,"payout_ref"?: string | null,"rate"?: number | null,"stage"?: number | null
                  }
                  Update: {
                    "affiliate_id"?: string,"amount_bs"?: number,"business_id"?: string | null,"business_name"?: string,"charge_bs"?: number,"charge_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"months"?: number | null,"paid_out_at"?: string | null,"payable_at"?: string,"payout_ref"?: string | null,"rate"?: number | null,"stage"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_commissions_affiliate_id_fkey"
      columns: ["affiliate_id"]
isOneToOne: false
      referencedRelation: "affiliates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_commissions_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_commissions_charge_id_fkey"
      columns: ["charge_id"]
isOneToOne: false
      referencedRelation: "plan_charges"
      referencedColumns: ["id"]
    }
                  ]
                },"reopen_requests": {
                  Row: {
                    "branch_id": string,"close_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"reason": string | null,"requested_by": string | null,"status": Database["public"]['Enums']["reopen_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"close_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Update: {
                    "branch_id"?: string,"close_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "reopen_requests_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reopen_requests_close_id_fkey"
      columns: ["close_id"]
isOneToOne: false
      referencedRelation: "shift_closes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reopen_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reopen_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_invoices": {
                  Row: {
                    "created_at": string,"customer_name": string,"customer_tax_id": string,"invoice_number": string | null,"marked_at": string | null,"marked_by": string | null,"sale_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_name": string,"customer_tax_id": string,"invoice_number"?: string | null,"marked_at"?: string | null,"marked_by"?: string | null,"sale_id": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_name"?: string,"customer_tax_id"?: string,"invoice_number"?: string | null,"marked_at"?: string | null,"marked_by"?: string | null,"sale_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_invoices_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_invoices_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: true
      referencedRelation: "sale_totals"
      referencedColumns: ["sale_id"]
    },{
      foreignKeyName: "sale_invoices_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: true
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_items": {
                  Row: {
                    "components": Json | null,"discount": number,"id": string,"product_id": string,"promotion_id": string | null,"qty": number,"sale_id": string,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "components"?: Json | null,"discount"?: number,"id"?: string,"product_id": string,"promotion_id"?: string | null,"qty": number,"sale_id": string,"unit_price"?: number
                  }
                  Update: {
                    "components"?: Json | null,"discount"?: number,"id"?: string,"product_id"?: string,"promotion_id"?: string | null,"qty"?: number,"sale_id"?: string,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_promotion_id_fkey"
      columns: ["promotion_id"]
isOneToOne: false
      referencedRelation: "promotions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sale_totals"
      referencedColumns: ["sale_id"]
    },{
      foreignKeyName: "sale_items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "branch_id": string,"business_date": string,"cash_part": number | null,"id": string,"occurred_at": string,"payment_method": Database["public"]['Enums']["payment_method"],"receipt_path": string | null,"recorded_by": string | null,"shift_id": string,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_date"?: string,"cash_part"?: number | null,"id"?: string,"occurred_at"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"],"receipt_path"?: string | null,"recorded_by"?: string | null,"shift_id": string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"business_date"?: string,"cash_part"?: number | null,"id"?: string,"occurred_at"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"],"receipt_path"?: string | null,"recorded_by"?: string | null,"shift_id"?: string,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_shift_id_branch_id_fkey"
      columns: ["shift_id","branch_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","branch_id"]
    },{
      foreignKeyName: "sales_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shift_closes": {
                  Row: {
                    "branch_id": string,"business_date": string,"closed_at": string | null,"closed_by": string | null,"counted": number | null,"id": string,"note": string | null,"opened_at": string,"opened_by": string | null,"opening": number,"reopened_at": string | null,"reopened_by": string | null,"shift_id": string,"status": Database["public"]['Enums']["close_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_date"?: string,"closed_at"?: string | null,"closed_by"?: string | null,"counted"?: number | null,"id"?: string,"note"?: string | null,"opened_at"?: string,"opened_by"?: string | null,"opening": number,"reopened_at"?: string | null,"reopened_by"?: string | null,"shift_id": string,"status"?: Database["public"]['Enums']["close_status"]
                  }
                  Update: {
                    "branch_id"?: string,"business_date"?: string,"closed_at"?: string | null,"closed_by"?: string | null,"counted"?: number | null,"id"?: string,"note"?: string | null,"opened_at"?: string,"opened_by"?: string | null,"opening"?: number,"reopened_at"?: string | null,"reopened_by"?: string | null,"shift_id"?: string,"status"?: Database["public"]['Enums']["close_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "shift_closes_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_closes_opened_by_fkey"
      columns: ["opened_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_closes_reopened_by_fkey"
      columns: ["reopened_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_closes_shift_id_branch_id_fkey"
      columns: ["shift_id","branch_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","branch_id"]
    }
                  ]
                },"shifts": {
                  Row: {
                    "archived_at": string | null,"branch_id": string,"created_at": string,"end_time": string,"id": string,"name": string,"position": number,"start_time": string,"tone": Database["public"]['Enums']["shift_tone"],"weekdays": (number)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"branch_id": string,"created_at"?: string,"end_time": string,"id"?: string,"name": string,"position"?: number,"start_time": string,"tone": Database["public"]['Enums']["shift_tone"],"weekdays"?: (number)[] | null
                  }
                  Update: {
                    "archived_at"?: string | null,"branch_id"?: string,"created_at"?: string,"end_time"?: string,"id"?: string,"name"?: string,"position"?: number,"start_time"?: string,"tone"?: Database["public"]['Enums']["shift_tone"],"weekdays"?: (number)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shifts_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"station_devices": {
                  Row: {
                    "branch_id": string,"created_at": string,"created_by": string | null,"id": string,"last_seen_at": string | null,"pair_code": string | null,"pair_expires_at": string | null,"revoked_at": string | null,"station_id": string,"token_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"last_seen_at"?: string | null,"pair_code"?: string | null,"pair_expires_at"?: string | null,"revoked_at"?: string | null,"station_id": string,"token_hash"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"last_seen_at"?: string | null,"pair_code"?: string | null,"pair_expires_at"?: string | null,"revoked_at"?: string | null,"station_id"?: string,"token_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "station_devices_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "station_devices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "station_devices_station_id_fkey"
      columns: ["station_id"]
isOneToOne: false
      referencedRelation: "stations"
      referencedColumns: ["id"]
    }
                  ]
                },"stations": {
                  Row: {
                    "business_id": string,"channel_key": string,"created_at": string,"id": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"channel_key"?: string,"created_at"?: string,"id"?: string,"name": string,"sort"?: number
                  }
                  Update: {
                    "business_id"?: string,"channel_key"?: string,"created_at"?: string,"id"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stations_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_deliveries": {
                  Row: {
                    "branch_id": string,"business_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"note": string | null,"product_id": string,"qty": number,"reason": string | null,"received_qty": number | null,"sent_by": string | null,"status": Database["public"]['Enums']["reopen_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"note"?: string | null,"product_id": string,"qty": number,"reason"?: string | null,"received_qty"?: number | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Update: {
                    "branch_id"?: string,"business_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"note"?: string | null,"product_id"?: string,"qty"?: number,"reason"?: string | null,"received_qty"?: number | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_deliveries_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_deliveries_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_deliveries_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_deliveries_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_deliveries_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "approved_by": string | null,"branch_id": string,"business_id": string,"id": string,"kind": Database["public"]['Enums']["stock_move_kind"],"loss_kind": Database["public"]['Enums']["loss_kind"] | null,"note": string | null,"occurred_at": string,"product_id": string,"qty": number,"reason": string | null,"recorded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_by"?: string | null,"branch_id": string,"business_id": string,"id"?: string,"kind": Database["public"]['Enums']["stock_move_kind"],"loss_kind"?: Database["public"]['Enums']["loss_kind"] | null,"note"?: string | null,"occurred_at"?: string,"product_id": string,"qty": number,"reason"?: string | null,"recorded_by"?: string | null
                  }
                  Update: {
                    "approved_by"?: string | null,"branch_id"?: string,"business_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["stock_move_kind"],"loss_kind"?: Database["public"]['Enums']["loss_kind"] | null,"note"?: string | null,"occurred_at"?: string,"product_id"?: string,"qty"?: number,"reason"?: string | null,"recorded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_requests": {
                  Row: {
                    "branch_id": string,"business_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"product_id": string,"qty": number,"reason": string | null,"requested_by": string | null,"status": Database["public"]['Enums']["reopen_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"business_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"product_id": string,"qty": number,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Update: {
                    "branch_id"?: string,"business_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"product_id"?: string,"qty"?: number,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["reopen_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_requests_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_requests_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_requests_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wa_accounts": {
                  Row: {
                    "business_id": string,"created_at": string,"display_phone": string | null,"paused_at": string | null,"phone_number_id": string,"token_secret_id": string | null,"waba_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"display_phone"?: string | null,"paused_at"?: string | null,"phone_number_id": string,"token_secret_id"?: string | null,"waba_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"display_phone"?: string | null,"paused_at"?: string | null,"phone_number_id"?: string,"token_secret_id"?: string | null,"waba_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wa_accounts_business_id_fkey"
      columns: ["business_id"]
isOneToOne: true
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"wa_conversations": {
                  Row: {
                    "business_id": string,"created_at": string,"handoff_at": string | null,"handoff_reason": string | null,"id": string,"last_customer_at": string | null,"muted_until": string | null,"name": string | null,"wa_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"handoff_at"?: string | null,"handoff_reason"?: string | null,"id"?: string,"last_customer_at"?: string | null,"muted_until"?: string | null,"name"?: string | null,"wa_id": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"handoff_at"?: string | null,"handoff_reason"?: string | null,"id"?: string,"last_customer_at"?: string | null,"muted_until"?: string | null,"name"?: string | null,"wa_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wa_conversations_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"wa_messages": {
                  Row: {
                    "body": string,"business_id": string,"conversation_id": string,"created_at": string,"id": string,"sender": string,"wa_message_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"business_id": string,"conversation_id": string,"created_at"?: string,"id"?: string,"sender": string,"wa_message_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"business_id"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"sender"?: string,"wa_message_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wa_messages_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wa_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "wa_conversations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "pending_balances": {
                  Row: {
                    "amount": number,"balance": number | null,"branch_id": string,"canceled_at": string | null,"canceled_by": string | null,"category": string,"concept": string,"created_at": string,"created_by": string | null,"due_on": string | null,"employee_id": string | null,"fixed_expense_id": string | null,"id": string,"owed_on": string,"paid": number | null,"payer": string,"reimbursement": boolean
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "pending_expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_canceled_by_fkey"
      columns: ["canceled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pending_expenses_fixed_expense_id_fkey"
      columns: ["fixed_expense_id"]
isOneToOne: false
      referencedRelation: "fixed_expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_totals": {
                  Row: {
                    "branch_id": string,"business_date": string,"cash_part": number | null,"items": number | null,"occurred_at": string,"payment_method": Database["public"]['Enums']["payment_method"],"receipt_path": string | null,"recorded_by": string | null,"sale_id": string,"shift_id": string,"total": number | null,"voided_at": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_shift_id_branch_id_fkey"
      columns: ["shift_id","branch_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id","branch_id"]
    }
                  ]
                }
          }
          Functions: {
            "add_order_deposit":
{ Args: { "p_amount": number,"p_id": string,"p_order": string,"p_payment": Database["public"]['Enums']["payment_method"],"p_shift": string,"p_to_owner": boolean }; Returns: undefined
                           },
"add_tab_table":
{ Args: { "p_order": string,"p_table": string }; Returns: undefined
                           },
"affiliate_pipeline":
{ Args: Record<PropertyKey, never>; Returns: {
              "business_id": string,"closed": boolean,"founder": boolean,"months": number,"name": string,"plan": Database["public"]['Enums']["plan"],"plan_until": string,"setup": boolean,"trial": boolean
            }[]
                           },
"affiliate_referrals":
{ Args: Record<PropertyKey, never>; Returns: {
              "businesses": number,"paying": number,"people": number
            }[]
                           },
"ai_hours":
{ Args: { "p_branch"?: string,"p_business": string,"p_dow"?: number,"p_from": string,"p_to": string }; Returns: Json
                           },
"ai_ideas_quota":
{ Args: { "p_business": string }; Returns: number
                           },
"ai_ideas_step":
{ Args: { "p_label": string,"p_user": string }; Returns: undefined
                           },
"ai_pairs":
{ Args: { "p_branch"?: string,"p_business": string,"p_dow"?: number,"p_from": string,"p_to": string }; Returns: Json
                           },
"ai_product_weekdays":
{ Args: { "p_branch"?: string,"p_business": string,"p_from": string,"p_product"?: string,"p_to": string }; Returns: Json
                           },
"answer_extra_shift":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"answer_fixed_change":
{ Args: { "p_accept": boolean,"p_change": string }; Returns: string
                           },
"answer_join":
{ Args: { "p_accept": boolean,"p_branch"?: string,"p_job_title"?: string,"p_request": string,"p_shift"?: string }; Returns: undefined
                           },
"answer_reopen":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"answer_stock_request":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"attach_sale_receipt":
{ Args: { "p_path": string,"p_sale": string }; Returns: undefined
                           },
"branch_team":
{ Args: { "p_branch": string }; Returns: {
              "avatar_url": string,"first_name": string,"is_owner": boolean,"job_title": string,"last_name": string,"person_id": string,"shift_ids": (string)[]
            }[]
                           },
"business_stats":
{ Args: { "p_business": string,"p_from": string,"p_to": string }; Returns: Json
                           },
"change_my_shifts":
{ Args: { "p_employee": string,"p_shifts": (string)[] }; Returns: undefined
                           },
"charge_order":
{ Args: { "p_items": Json,"p_order": string,"p_payment": Database["public"]['Enums']["payment_method"],"p_sale": string,"p_shift": string }; Returns: string
                           },
"charge_tab":
{ Args: { "p_cash_part"?: number,"p_invoice"?: Json,"p_order": string,"p_payment": Database["public"]['Enums']["payment_method"],"p_sale": string,"p_shift": string }; Returns: string
                           },
"claim_paid":
{ Args: { "p_order": string }; Returns: undefined
                           },
"claim_referral":
{ Args: { "p_code": string }; Returns: boolean
                           },
"create_business":
{ Args: { "p_branch_address": string,"p_branch_name": string,"p_branch_slug": string,"p_description"?: string,"p_kind"?: Database["public"]['Enums']["business_kind"],"p_listed"?: boolean,"p_name": string,"p_shifts": Json,"p_slug": string }; Returns: string
                           },
"create_plan_charge":
{ Args: { "p_branches": number,"p_business": string,"p_method": Database["public"]['Enums']["charge_method"],"p_period": Database["public"]['Enums']["plan_period"],"p_plan"?: Database["public"]['Enums']["plan"] }; Returns: string
                           },
"create_station_code":
{ Args: { "p_branch": string,"p_station": string }; Returns: string
                           },
"decide_overtime":
{ Args: { "p_id": string,"p_note"?: string,"p_status": Database["public"]['Enums']["overtime_status"] }; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"deliver_items":
{ Args: { "p_item"?: string,"p_order": string }; Returns: undefined
                           },
"directory_business":
{ Args: { "p_slug": string }; Returns: Json
                           },
"founder_promo":
{ Args: { "p_business"?: string,"p_referred"?: boolean }; Returns: {
              "active": boolean,"discount": number,"founder_until": string,"months": number,"referred": boolean,"slots": number,"taken": number
            }[]
                           },
"has_password":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_invoiced":
{ Args: { "p_number": string,"p_sale": string }; Returns: undefined
                           },
"merge_tabs":
{ Args: { "p_from": string,"p_into": string }; Returns: undefined
                           },
"move_tab":
{ Args: { "p_order": string,"p_table": string }; Returns: undefined
                           },
"open_tab":
{ Args: { "p_branch": string,"p_guests"?: number,"p_id": string,"p_label"?: string,"p_table"?: string }; Returns: string
                           },
"pair_station":
{ Args: { "p_code": string,"p_token": string }; Returns: boolean
                           },
"pay_pending_expense":
{ Args: { "p_amount": number,"p_payment": string,"p_pending": string,"p_shift"?: string }; Returns: undefined
                           },
"pay_pending_from_pocket":
{ Args: { "p_amount": number,"p_payment": string,"p_pending": string }; Returns: undefined
                           },
"propose_fixed_change":
{ Args: { "p_changes": Json,"p_fixed": string }; Returns: string
                           },
"public_menu_on":
{ Args: { "p_path": string }; Returns: boolean
                           },
"reassign_tabs":
{ Args: { "p_branch": string,"p_from": string,"p_order"?: string,"p_to": string }; Returns: number
                           },
"receive_stock":
{ Args: { "p_delivery": string,"p_note"?: string,"p_qty": number }; Returns: undefined
                           },
"record_stock_move":
{ Args: { "p_branch": string,"p_kind": Database["public"]['Enums']["stock_move_kind"],"p_loss_kind"?: Database["public"]['Enums']["loss_kind"],"p_product": string,"p_qty": number,"p_reason": string }; Returns: undefined
                           },
"referral_claimable":
{ Args: { "p_code": string }; Returns: string
                           },
"referral_invite":
{ Args: { "p_code": string }; Returns: {
              "name": string
            }[]
                           },
"refund_order_deposit":
{ Args: { "p_id": string,"p_order": string,"p_shift": string }; Returns: undefined
                           },
"register_sale":
{ Args: { "p_branch": string,"p_invoice"?: Json,"p_items": Json,"p_payment": Database["public"]['Enums']["payment_method"],"p_sale": string,"p_shift": string,"p_sold_at"?: string }; Returns: string
                           },
"reject_void":
{ Args: { "p_item": string }; Returns: undefined
                           },
"request_bill":
{ Args: { "p_order": string }; Returns: undefined
                           },
"request_extra_shift":
{ Args: { "p_reason"?: string,"p_shift": string }; Returns: string
                           },
"request_join":
{ Args: { "p_branch"?: string,"p_business": string,"p_message"?: string }; Returns: string
                           },
"request_reopen":
{ Args: { "p_close": string,"p_reason"?: string }; Returns: string
                           },
"request_stock_entry":
{ Args: { "p_branch": string,"p_product": string,"p_qty": number,"p_reason"?: string }; Returns: string
                           },
"request_void":
{ Args: { "p_item": string,"p_reason": string }; Returns: undefined
                           },
"respond_invitation":
{ Args: { "p_accept": boolean,"p_employee": string }; Returns: undefined
                           },
"revoke_station_device":
{ Args: { "p_device": string }; Returns: undefined
                           },
"salon_report":
{ Args: { "p_branch": string,"p_from": string,"p_to": string }; Returns: Json
                           },
"save_ai_ideas":
{ Args: { "p_business": string,"p_by": string,"p_ideas": Json,"p_model": string,"p_period": string,"p_steps"?: Json }; Returns: string
                           },
"save_promotion":
{ Args: { "p_branch_ids": (string)[],"p_business": string,"p_buy": number,"p_ends_on": string,"p_id": string,"p_kind": Database["public"]['Enums']["promo_kind"],"p_name": string,"p_pay": number,"p_percent": number,"p_price": number,"p_product_ids": (string)[],"p_starts_on": string,"p_weekdays": (number)[] }; Returns: string
                           },
"search_businesses":
{ Args: { "p_kind"?: Database["public"]['Enums']["business_kind"],"p_page"?: number,"p_query"?: string }; Returns: {
              "accepts_requests": boolean,"branches": Json,"description": string,"id": string,"image_path": string,"kind": Database["public"]['Enums']["business_kind"],"name": string,"relation": string,"slug": string,"total": number
            }[]
                           },
"search_people":
{ Args: { "p_business": string,"p_page"?: number,"p_query": string }; Returns: {
              "avatar_url": string,"by_email": boolean,"email": string,"first_name": string,"id": string,"last_name": string,"total": number
            }[]
                           },
"send_stock":
{ Args: { "p_branch": string,"p_product": string,"p_qty": number,"p_reason"?: string }; Returns: boolean
                           },
"send_ticket":
{ Args: { "p_items": Json,"p_order": string,"p_ticket": string }; Returns: undefined
                           },
"set_close_note":
{ Args: { "p_close": string,"p_note": string }; Returns: undefined
                           },
"set_payout_qr":
{ Args: { "p_path": string }; Returns: undefined
                           },
"set_portions":
{ Args: { "p_branch": string,"p_product": string,"p_total": number }; Returns: undefined
                           },
"set_task_status":
{ Args: { "p_status": string,"p_task": string }; Returns: undefined
                           },
"start_trial":
{ Args: { "p_business": string }; Returns: string
                           },
"station_board":
{ Args: { "p_token": string }; Returns: Json
                           },
"station_set_portions":
{ Args: { "p_product": string,"p_token": string,"p_total": number }; Returns: undefined
                           },
"station_set_status":
{ Args: { "p_status": string,"p_task": string,"p_token": string }; Returns: undefined
                           },
"suggested_portions":
{ Args: { "p_branch": string }; Returns: {
              "product_id": string,"qty": number
            }[]
                           },
"table_call":
{ Args: { "p_kind": string,"p_token": string }; Returns: undefined
                           },
"table_view":
{ Args: { "p_token": string }; Returns: Json
                           },
"transfer_ownership":
{ Args: { "p_employee": string }; Returns: undefined
                           },
"trial_offer":
{ Args: { "p_business": string }; Returns: number
                           },
"void_item":
{ Args: { "p_item": string,"p_qty"?: number,"p_reason"?: string }; Returns: undefined
                           },
"void_sale":
{ Args: { "p_sale": string }; Returns: undefined
                           },
"void_tab":
{ Args: { "p_order": string,"p_reason"?: string }; Returns: undefined
                           },
"wa_account":
{ Args: { "p_phone_number_id": string }; Returns: Json
                           },
"wa_buscar_producto":
{ Args: { "p_business": string,"p_query": string }; Returns: Json
                           },
"wa_horarios":
{ Args: { "p_business": string }; Returns: Json
                           },
"wa_pasar_a_persona":
{ Args: { "p_business": string,"p_conversation": string,"p_motivo": string }; Returns: undefined
                           },
"wa_promociones":
{ Args: { "p_business": string }; Returns: Json
                           },
"wa_resume_conversation":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"wa_set_paused":
{ Args: { "p_business": string,"p_paused": boolean }; Returns: undefined
                           },
"withdraw_fixed_change":
{ Args: { "p_change": string }; Returns: undefined
                           }
          }
          Enums: {
            "business_kind": "tienda"|"ropa"|"restaurante","charge_method": "qr"|"transferencia"|"tarjeta","close_status": "en-curso"|"cerrado","employee_status": "activo"|"invitado","expense_frequency": "semanal"|"quincenal"|"mensual"|"diario","join_status": "pendiente"|"aceptada"|"rechazada","loss_kind": "perdido"|"roto"|"defectuoso"|"vencido"|"otro","notification_kind": "invitation"|"invitation_answer"|"cash_mismatch"|"low_stock"|"shift_change"|"plan_expiring"|"plan_expired"|"shift_closed"|"shift_reminder"|"shift_late"|"reopen_request"|"reopen_answer"|"reopen_sent"|"ownership"|"join_request"|"join_answer"|"shift_overdue"|"stock_request"|"stock_answer"|"stock_delivery"|"stock_received"|"expense_added"|"cash_withdrawal"|"stock_move"|"wa_handoff"|"shift_opened_late"|"shift_opened_early"|"extra_shift_request"|"extra_shift_answer"|"app_release"|"category_request"|"category_answer"|"fixed_change_request"|"fixed_change_answer"|"sale_voided"|"ai_ideas_ready"|"shift_closing"|"dish_ready"|"void_request"|"table_call","overtime_status": "pendiente"|"pagada"|"descontada"|"repuesta","payment_method": "efectivo"|"qr"|"transferencia","plan": "Gratis"|"Negocio"|"Sucursales"|"Pro","plan_period": "mensual"|"anual","promo_kind": "percent"|"price"|"bundle","reopen_status": "pendiente"|"aceptada"|"rechazada"|"vencida","shift_tone": "morning"|"afternoon"|"night","stock_move_kind": "entrada"|"merma"|"ajuste"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "business_kind": ["tienda", "ropa", "restaurante"],"charge_method": ["qr", "transferencia", "tarjeta"],"close_status": ["en-curso", "cerrado"],"employee_status": ["activo", "invitado"],"expense_frequency": ["semanal", "quincenal", "mensual", "diario"],"join_status": ["pendiente", "aceptada", "rechazada"],"loss_kind": ["perdido", "roto", "defectuoso", "vencido", "otro"],"notification_kind": ["invitation", "invitation_answer", "cash_mismatch", "low_stock", "shift_change", "plan_expiring", "plan_expired", "shift_closed", "shift_reminder", "shift_late", "reopen_request", "reopen_answer", "reopen_sent", "ownership", "join_request", "join_answer", "shift_overdue", "stock_request", "stock_answer", "stock_delivery", "stock_received", "expense_added", "cash_withdrawal", "stock_move", "wa_handoff", "shift_opened_late", "shift_opened_early", "extra_shift_request", "extra_shift_answer", "app_release", "category_request", "category_answer", "fixed_change_request", "fixed_change_answer", "sale_voided", "ai_ideas_ready", "shift_closing", "dish_ready", "void_request", "table_call"],"overtime_status": ["pendiente", "pagada", "descontada", "repuesta"],"payment_method": ["efectivo", "qr", "transferencia"],"plan": ["Gratis", "Negocio", "Sucursales", "Pro"],"plan_period": ["mensual", "anual"],"promo_kind": ["percent", "price", "bundle"],"reopen_status": ["pendiente", "aceptada", "rechazada", "vencida"],"shift_tone": ["morning", "afternoon", "night"],"stock_move_kind": ["entrada", "merma", "ajuste"]
          }
        }
} as const
