import type {
  MissingProtectionId,
  MissingProtectionMeta,
  RiskCategoryId,
  RiskCategoryMeta,
} from "@/lib/types";

export const RISK_CATEGORIES: Record<RiskCategoryId, RiskCategoryMeta> = {
  hidden_or_junk_fee: {
    id: "hidden_or_junk_fee",
    label: "Hidden or Junk Fee",
    shortDescription: "Non-refundable administrative, move-in, amenity, or processing fees.",
    plainEnglish:
      "This clause adds non-refundable fees on top of your base rent or deposit (such as admin, move-in, portal, or mandatory package fees) that you will not get back at move-out.",
    negotiationQuestion:
      "Can you clarify what this fee covers and whether it can be waived or credited toward the first month's rent?",
    defaultSeverity: 4,
  },
  auto_renewal_trap: {
    id: "auto_renewal_trap",
    label: "Auto-Renewal Trap",
    shortDescription: "Automatic lease renewal with long notice windows or rent escalations.",
    plainEnglish:
      "Unless you send formal written notice well in advance (often 60–90 days), your lease automatically locks you into another full term or a higher month-to-month rate.",
    negotiationQuestion:
      "Can we change this so the lease converts to a standard 30-day month-to-month notice rather than auto-renewing for a full term?",
    defaultSeverity: 4,
  },
  security_deposit_forfeiture: {
    id: "security_deposit_forfeiture",
    label: "Security Deposit Forfeiture",
    shortDescription: "Broad deductions, automatic cleaning fees, or vague forfeiture rules.",
    plainEnglish:
      "This language lets the landlord automatically deduct flat cleaning/carpet fees or withhold your deposit for normal wear and tear without itemized proof.",
    negotiationQuestion:
      "Can we specify that deductions require itemized receipts and exclude normal wear and tear?",
    defaultSeverity: 4,
  },
  repair_liability_shift: {
    id: "repair_liability_shift",
    label: "Repair Liability Shift",
    shortDescription: "Shifts appliance, plumbing, HVAC, or habitability repairs onto the tenant.",
    plainEnglish:
      "This clause pushes maintenance or major repair costs (or waives your right to request habitability remedies) that are normally the landlord's responsibility.",
    negotiationQuestion:
      "Can we clarify that structural, HVAC, plumbing, and major appliance repairs due to normal aging remain the landlord's responsibility?",
    defaultSeverity: 5,
  },
  early_termination_penalty: {
    id: "early_termination_penalty",
    label: "Early Termination Penalty",
    shortDescription: "Steep lease-break fees or full remaining rent acceleration.",
    plainEnglish:
      "Breaking the lease early triggers a heavy lump-sum penalty (often 2+ months' rent or the entire remaining lease balance) with no cap or re-letting credit.",
    negotiationQuestion:
      "If I ever need to relocate, can we include a reasonable buyout cap (e.g., 1–2 months' rent) or credit me once a replacement tenant moves in?",
    defaultSeverity: 4,
  },
  entry_without_notice: {
    id: "entry_without_notice",
    label: "Entry Without Notice",
    shortDescription: "Allows landlord entry at any time without advance written notice.",
    plainEnglish:
      "This clause gives the landlord broad permission to enter your unit for inspections or showings with little or no advance notice.",
    negotiationQuestion:
      "Can we add a standard 24-hour advance written notice requirement for all non-emergency entries?",
    defaultSeverity: 4,
  },
  arbitration_or_waiver: {
    id: "arbitration_or_waiver",
    label: "Rights Waiver / Forced Arbitration",
    shortDescription: "Waives jury trial, small claims, class actions, or statutory tenant rights.",
    plainEnglish:
      "You are asked to give up standard legal remedies—such as going to small claims court, withholding rent for uninhabitable conditions, or holding the landlord liable for negligence.",
    negotiationQuestion:
      "Can we carve out small claims court and statutory tenant protections from this waiver?",
    defaultSeverity: 5,
  },
  excessive_late_fee: {
    id: "excessive_late_fee",
    label: "Excessive Late Fee",
    shortDescription: "High flat late fees, daily compounding penalties, or no grace period.",
    plainEnglish:
      "Missing rent by even a day triggers steep flat fees or compounding daily charges, sometimes classified as 'additional rent' that can accelerate eviction.",
    negotiationQuestion:
      "Could we include a 3–5 day grace period and cap the late fee at a flat reasonable amount?",
    defaultSeverity: 3,
  },
  unilateral_rule_changes: {
    id: "unilateral_rule_changes",
    label: "Unilateral Rule Changes",
    shortDescription: "Landlord can modify building rules or add fees mid-lease.",
    plainEnglish:
      "This allows the landlord to change community policies, parking rules, or fee schedules during your lease term without your written consent.",
    negotiationQuestion:
      "Can we add that rule changes during the lease term will not increase my financial obligations or materially restrict my use of the unit?",
    defaultSeverity: 3,
  },
  guest_or_sublet_restriction: {
    id: "guest_or_sublet_restriction",
    label: "Strict Guest or Sublet Limits",
    shortDescription: "Unusually tight overnight guest limits or blanket sublease bans.",
    plainEnglish:
      "Overnight guests staying more than a few days may trigger extra per-day charges or lease violations, or subletting/roommate changes are prohibited even with approval.",
    negotiationQuestion:
      "How strictly is the guest limit enforced for visiting family, and can subletting be allowed with reasonable landlord approval?",
    defaultSeverity: 3,
  },
  utility_or_cam_passthrough: {
    id: "utility_or_cam_passthrough",
    label: "Utility / RUBS Pass-Through",
    shortDescription: "Shared building utility billing (RUBS) or uncapped common-area fees.",
    plainEnglish:
      "Instead of paying only for your metered usage, you may be billed a formulaic share of the entire building's water, trash, or common-area expenses.",
    negotiationQuestion:
      "What has the average monthly utility/RUBS bill been for this unit over the past year, and is there a cap?",
    defaultSeverity: 3,
  },
  attorney_fee_shifting: {
    id: "attorney_fee_shifting",
    label: "One-Sided Attorney Fees",
    shortDescription: "Tenant pays landlord's legal fees, even without mutual recovery.",
    plainEnglish:
      "This clause requires you to cover the landlord's legal and collection costs in a dispute, often without giving you the same right if you win.",
    negotiationQuestion:
      "Can we make the attorney-fee provision mutual so it applies to whichever party prevails?",
    defaultSeverity: 4,
  },
  abandonment_or_property_seizure: {
    id: "abandonment_or_property_seizure",
    label: "Harsh Abandonment / Property Seizure",
    shortDescription:
      "Short absence allows immediate lease termination or removal/disposal of tenant's belongings.",
    plainEnglish:
      "Being away for a short window (e.g., 7 days) could let the landlord declare the unit abandoned, terminate the lease immediately, and remove your personal belongings.",
    negotiationQuestion:
      "Can we clarify that abandonment only applies if rent is unpaid AND I haven't responded to written notice, rather than a short vacation or work trip?",
    defaultSeverity: 5,
  },
  broad_damage_or_loss_liability: {
    id: "broad_damage_or_loss_liability",
    label: "Uncapped Damage / Loss-of-Income Liability",
    shortDescription:
      "Holds tenant liable for landlord's lost rental income, third-party/pet damage regardless of fault, or restoring to original condition beyond wear and tear.",
    plainEnglish:
      "This expands your financial exposure beyond direct repair costs—potentially charging you for the landlord's lost rental income, damage caused by someone else's pet, or restoring the unit to 'original condition' without a normal wear-and-tear exception.",
    negotiationQuestion:
      "Can we limit damage liability to actual, documented repair costs (excluding normal wear and tear) and cap or insure any consequential loss-of-income claims?",
    defaultSeverity: 3,
  },
};

export const MISSING_PROTECTIONS: Record<MissingProtectionId, MissingProtectionMeta> = {
  deposit_return_timeline: {
    id: "deposit_return_timeline",
    label: "No Security Deposit Return Timeline",
    description:
      "We didn't find a clear deadline (e.g., 14–30 days after move-out) stating when your security deposit and itemized deductions must be returned.",
    negotiationQuestion:
      "Can we write in the exact number of days after move-out by which the security deposit will be returned?",
  },
  entry_notice_period: {
    id: "entry_notice_period",
    label: "No Advance Notice Period for Entry",
    description:
      "The lease doesn't appear to specify an advance notice window (typically 24 hours) before the landlord can enter for non-emergency reasons.",
    negotiationQuestion:
      "Can we add a clause confirming 24 hours' advance written notice for non-emergency entry?",
  },
  landlord_repair_duty: {
    id: "landlord_repair_duty",
    label: "No Clear Landlord Maintenance Obligation",
    description:
      "We didn't detect a clause stating the landlord's responsibility to maintain structural systems, plumbing, heating, and appliances in working order.",
    negotiationQuestion:
      "Can we explicitly confirm that major systems (HVAC, plumbing, roof, appliances) are maintained at the landlord's expense?",
  },
  grace_period_for_rent: {
    id: "grace_period_for_rent",
    label: "No Rent Grace Period Mentioned",
    description:
      "The lease doesn't clearly specify a grace period (commonly 3–5 days) before late fees apply.",
    negotiationQuestion:
      "Is there a standard grace period after the 1st of the month before a late fee is charged?",
  },
};

export const SAMPLE_LEASE_TEXT = `RESIDENTIAL LEASE AGREEMENT

SECTION 1: PARTIES AND PREMISES
This Residential Lease Agreement is entered into between Oakridge Property Management LLC ("Landlord") and Tenant for the premises located at 412 Maple Street, Apt 3B. Monthly Base Rent is $2,150.00 due on the 1st of each month.

SECTION 2: MOVE-IN FEES AND ADDITIONAL RENT
Tenant agrees to pay a non-refundable administrative fee of $450.00, a mandatory $65.00/month technology and valet trash package fee, and a $250.00 move-in coordination fee prior to receiving keys. All fees under this lease shall be deemed Additional Rent.

SECTION 3: LATE FEES
If rent is not received by 5:00 PM on the 1st day of the month, Tenant shall pay an immediate late fee of $150.00 plus $25.00 per day for each additional day rent remains unpaid.

SECTION 4: SECURITY DEPOSIT
Tenant shall deposit $2,150.00. Upon move-out, a mandatory $350.00 professional carpet cleaning and repainting fee shall be automatically deducted from the security deposit regardless of unit condition.

SECTION 5: REPAIRS AND MAINTENANCE
Tenant accepts the premises AS-IS. Tenant agrees to pay the first $250.00 of any repair request, including plumbing, appliance, or HVAC service calls, and waives all rights to withhold rent or deduct repair costs for any reason.

SECTION 6: AUTOMATIC RENEWAL
This Lease shall automatically renew for an additional twelve (12) month term at a 6% rent increase unless Tenant delivers written notice via certified mail at least ninety (90) days prior to the expiration date.

SECTION 7: EARLY TERMINATION
If Tenant vacates prior to the end of the lease term, the entire remaining balance of rent for the lease term shall immediately become due and payable as liquidated damages, in addition to forfeiture of the security deposit.

SECTION 8: LANDLORD ENTRY AND RULES
Landlord and its agents may enter the premises at any time without prior notice to inspect the unit or show it to prospective tenants. Landlord reserves the right to modify community rules and fee schedules at any time upon posting notice in the lobby.

SECTION 9: DISPUTES AND LEGAL FEES
Tenant waives any right to a jury trial or class action and agrees to pay all of Landlord's reasonable attorney fees and collection costs incurred in enforcing any term of this Agreement.`;
