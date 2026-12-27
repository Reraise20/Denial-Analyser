import { useState, useRef, useEffect } from "react";
import Head from "next/head";

const DENIAL_CODES = {
  // CARC meanings checked against https://x12.org/codes/claim-adjustment-reason-codes (Dec 2026).
  // Descriptions are plain-English paraphrases. A code left out here is looked up by live search.
  // ── PATIENT RESPONSIBILITY ──
  "CO-1": { label:"Deductible", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Deductible amount" },
  "CO-2": { label:"Coinsurance", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Coinsurance amount" },
  "CO-3": { label:"Copay", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Co-payment amount" },
  "CO-66": { label:"Blood Deductible", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Blood deductible amount" },
  "CO-85": { label:"Patient Interest", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Patient interest adjustment (patient responsibility only)" },
  "CO-178": { label:"Spend-down Not Met", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Patient has not met the required spend-down requirements" },
  "CO-201": { label:"WC Set-aside", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Patient is responsible for the amount through a workers' compensation set-aside arrangement or other agreement" },
  "CO-229": { label:"Medicare 12X Partial Charge", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Partial charge amount not considered by Medicare because the claim used Type of Bill 12X" },
  "CO-238": { label:"Ineligible Period Reduction", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Claim spans eligible and ineligible coverage periods; this is the reduction for the ineligible period" },
  "CO-247": { label:"Inst. Professional Deductible", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Deductible for a professional service rendered in an institutional setting and billed on an institutional claim" },
  // ── CODING ERROR ──
  "CO-4": { label:"Modifier Inconsistent", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code is inconsistent with the modifier used" },
  "CO-5": { label:"POS Inconsistent", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code or type of bill is inconsistent with the place of service" },
  "CO-6": { label:"Inconsistent With Age", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure or revenue code is inconsistent with the patient's age" },
  "CO-7": { label:"Inconsistent With Gender", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure or revenue code is inconsistent with the patient's gender" },
  "CO-8": { label:"Provider Type/Specialty", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code is inconsistent with the provider type or specialty (taxonomy)" },
  "CO-9": { label:"Diagnosis vs Age", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis is inconsistent with the patient's age" },
  "CO-10": { label:"Diagnosis vs Gender", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis is inconsistent with the patient's gender" },
  "CO-11": { label:"Diagnosis vs Procedure", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis is inconsistent with the procedure" },
  "CO-12": { label:"Diagnosis vs Provider Type", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis is inconsistent with the provider type" },
  "CO-146": { label:"Invalid Diagnosis", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis was invalid for the date(s) of service reported" },
  "CO-181": { label:"Invalid Procedure Code", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code was invalid on the date of service" },
  "CO-182": { label:"Invalid Modifier", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure modifier was invalid on the date of service" },
  "CO-189": { label:"Unlisted Code Used", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Unlisted or not-otherwise-classified code was billed when a specific code exists for the service" },
  "CO-199": { label:"Revenue/Proc Mismatch", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Revenue code and procedure code do not match" },
  "CO-240": { label:"Diagnosis vs Birth Weight", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Diagnosis is inconsistent with the patient's birth weight" },
  // ── COVERAGE DENIAL ──
  "CO-40": { label:"Not Emergent/Urgent", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Charges do not meet the qualifications for emergent or urgent care" },
  "CO-49": { label:"Routine/Preventive", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered because it is a routine or preventive exam, or a screening procedure done with one" },
  "CO-51": { label:"Pre-existing Condition", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered because it is a pre-existing condition" },
  "CO-53": { label:"Services by Relative", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Services by an immediate relative or member of the same household are not covered" },
  "CO-54": { label:"Multiple Physicians", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Multiple physicians or assistants are not covered in this case" },
  "CO-55": { label:"Experimental", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Procedure, treatment, or drug is deemed experimental or investigational by the payer" },
  "CO-56": { label:"Not Proven Effective", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Procedure or treatment has not been deemed proven to be effective by the payer" },
  "CO-58": { label:"Invalid Treatment Setting", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Treatment was deemed to have been rendered in an inappropriate or invalid place of service" },
  "CO-60": { label:"Outpatient Near Inpatient", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Outpatient services are not covered when performed close to an inpatient stay" },
  "CO-78": { label:"Non-covered Days", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered days or room charge adjustment" },
  "CO-96": { label:"Non-covered Charge", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered charge(s); the remark code gives the specific reason" },
  "CO-170": { label:"Provider Type Not Payable", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Payment is denied when performed or billed by this type of provider" },
  "CO-171": { label:"Provider/Facility Type", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Payment is denied when performed or billed by this type of provider in this type of facility" },
  "CO-173": { label:"Not Prescribed", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Service or equipment was not prescribed by a physician" },
  "CO-174": { label:"Not Prescribed Before Delivery", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Service was not prescribed prior to delivery" },
  "CO-176": { label:"Prescription Not Current", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Prescription is not current" },
  "CO-183": { label:"Referring Provider Ineligible", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Referring provider is not eligible to refer the service billed" },
  "CO-184": { label:"Ordering Provider Ineligible", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Prescribing or ordering provider is not eligible to prescribe or order the service billed" },
  "CO-185": { label:"Rendering Provider Ineligible", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Rendering provider is not eligible to perform the service billed" },
  "CO-188": { label:"Outside FDA Use", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Product or procedure is only covered when used according to FDA recommendations" },
  "CO-202": { label:"Personal Comfort", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered personal comfort or convenience services" },
  "CO-204": { label:"Not Covered by Plan", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Service, equipment, or drug is not covered under the patient's current benefit plan" },
  "CO-233": { label:"Hospital-acquired/Error", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Services relate to treatment of a hospital-acquired condition or preventable medical error" },
  "CO-242": { label:"Out of Network", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Services were not provided by network or primary care providers" },
  // ── MEDICAL NECESSITY ──
  "CO-50": { label:"Not Medically Necessary", category:"Medical Necessity", color:"#dc2626", icon:"🏥", description:"Non-covered because the payer does not deem the service a medical necessity" },
  "CO-167": { label:"Diagnosis Not Covered", category:"Medical Necessity", color:"#dc2626", icon:"🏥", description:"This diagnosis is not covered" },
  "CO-150": { label:"Level Not Supported", category:"Medical Necessity", color:"#dc2626", icon:"🏥", description:"Payer deems the information submitted does not support this level of service" },
  "CO-151": { label:"Frequency Not Supported", category:"Medical Necessity", color:"#dc2626", icon:"🏥", description:"Payer deems the information submitted does not support this many or this frequency of services" },
  // ── NCCI BUNDLING ──
  "CO-59": { label:"Multiple Procedures", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Processed under multiple or concurrent procedure rules" },
  "CO-97": { label:"Payment Included", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Benefit for this service is included in the payment or allowance for another service already adjudicated" },
  "CO-231": { label:"Mutually Exclusive", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Mutually exclusive procedures cannot be done in the same day or setting" },
  "CO-234": { label:"Not Paid Separately", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"This procedure is not paid separately; a remark code should give the reason" },
  "CO-236": { label:"NCCI Combination Conflict", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Procedure or procedure/modifier combination is not compatible with another procedure or combination on the same day under NCCI or workers' compensation rules" },
  "CO-B15": { label:"Requires Qualifying Svc", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Service requires a qualifying service or procedure that has not been received or adjudicated" },
  // ── DUPLICATE ──
  "CO-18": { label:"Duplicate Claim", category:"Duplicate", color:"#f97316", icon:"🔁", description:"Exact duplicate claim or service" },
  "CO-193": { label:"Original Decision Stands", category:"Duplicate", color:"#f97316", icon:"🔁", description:"Original payment decision is maintained; on review the claim was processed properly" },
  // ── ADMIN/PROCESS ──
  "CO-16": { label:"Claim Lacks Info", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Claim or service lacks information or has submission/billing errors" },
  "CO-31": { label:"Patient Not Identified", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Patient cannot be identified as the payer's insured" },
  "CO-125": { label:"Submission Error (retired)", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Submission or billing error; code retired 11/01/2013" },
  "CO-129": { label:"Prior Processing Incorrect", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Prior processing information appears incorrect" },
  "CO-140": { label:"ID/Name Mismatch", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Patient's health identification number and name do not match" },
  "CO-163": { label:"Attachment Not Received", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Attachment or documentation referenced on the claim was not received" },
  "CO-168": { label:"Medical Plan (retired)", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Service considered under the medical plan, not covered by the dental plan; code retired 05/01/2018" },
  "CO-192": { label:"Non-standard Code", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Non-standard adjustment code from a paper remittance, used when no standard code maps" },
  "CO-226": { label:"Provider Info Not Received", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Information requested from the billing or rendering provider was not provided, was late, or was insufficient" },
  "CO-227": { label:"Patient Info Not Received", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Information requested from the patient or insured was not provided or was insufficient" },
  "CO-228": { label:"Prior Payer Info Missing", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Denied because the provider or subscriber did not supply requested information to a previous payer" },
  "CO-230": { label:"No Code Available (retired)", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"No CPT/HCPCS code available to describe the service; code retired 07/01/2014" },
  "CO-239": { label:"Split Claim Required", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Claim spans eligible and ineligible coverage periods; rebill as separate claims" },
  "CO-246": { label:"Reporting Only", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Non-payable code used for required reporting only" },
  "CO-250": { label:"Wrong Attachment", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"The attachment received was not the one expected; the expected document is still missing" },
  "CO-252": { label:"Attachment Required", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"An attachment or other documentation is required to adjudicate the claim" },
  "CO-254": { label:"Send to Medical Plan", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Claim was received by the dental plan but benefits are not available; submit to the patient's medical plan" },
  "CO-224": { label:"Identity Theft", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Patient identification was compromised by identity theft; identity verification is required" },
  // ── AUTH/REFERRAL ──
  "CO-15": { label:"Auth Invalid (retired)", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Authorization number is missing, invalid, or does not apply to the billed services or provider; code retired 05/01/2018" },
  "CO-17": { label:"Info Missing (retired)", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Requested information was not provided or was insufficient; code retired 07/01/2009" },
  "CO-39": { label:"Auth Request Denied", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Services were denied at the time authorization or pre-certification was requested" },
  "CO-61": { label:"No Second Opinion", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Adjusted for failure to obtain a second surgical opinion" },
  "CO-197": { label:"Pre-cert Absent", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Precertification, authorization, notification, or pre-treatment is absent" },
  "CO-198": { label:"Pre-cert Exceeded", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Precertification, authorization, notification, or pre-treatment is exceeded" },
  "CO-243": { label:"Not Authorized by PCP", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Services were not authorized by network or primary care providers" },
  // ── COORDINATION OF BENEFITS ──
  "CO-19": { label:"Work-related Injury", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Work-related injury or illness; liability of the workers' compensation carrier" },
  "CO-20": { label:"Liability Carrier", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Injury or illness is covered by the liability carrier" },
  "CO-21": { label:"No-fault Carrier", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Injury or illness is the liability of the no-fault carrier" },
  "CO-22": { label:"Other Payer/COB", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Care may be covered by another payer per coordination of benefits" },
  "CO-23": { label:"Prior Payer Adjudication", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Impact of prior payer(s) adjudication, including payments and adjustments" },
  "CO-109": { label:"Wrong Payer", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Claim or service is not covered by this payer; send it to the correct payer or contractor" },
  "CO-136": { label:"Prior Payer Rules", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Failure to follow the prior payer's coverage rules" },
  "CO-195": { label:"Refund to Other Payer", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Refund issued to an erroneous priority payer for this claim or service" },
  // ── ELIGIBILITY ──
  "CO-13": { label:"Death Before DOS", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Date of death precedes the date of service" },
  "CO-14": { label:"DOB After DOS", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Date of birth follows the date of service" },
  "CO-26": { label:"Before Coverage", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Expenses were incurred prior to coverage" },
  "CO-27": { label:"After Coverage Ended", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Expenses were incurred after coverage terminated" },
  "CO-33": { label:"No Dependent Coverage", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Insured has no dependent coverage" },
  "CO-166": { label:"After Payer Responsibility", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Submitted after this payer's responsibility for processing claims under the plan ended" },
  "CO-177": { label:"Eligibility Not Met", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Patient has not met the required eligibility requirements" },
  "CO-179": { label:"Waiting Period", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Patient has not met the required waiting requirements" },
  "CO-180": { label:"Residency Not Met", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Patient has not met the required residency requirements" },
  "CO-200": { label:"Lapse in Coverage", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Expenses were incurred during a lapse in coverage" },
  // ── TIMELY FILING ──
  "CO-29": { label:"Timely Filing", category:"Timely Filing", color:"#0ea5e9", icon:"📅", description:"The time limit for filing has expired" },
  // ── COVERAGE LIMIT ──
  "CO-35": { label:"Lifetime Max", category:"Coverage Limit", color:"#dc2626", icon:"🚫", description:"Lifetime benefit maximum has been reached" },
  "CO-119": { label:"Benefit Max Reached", category:"Coverage Limit", color:"#dc2626", icon:"🚫", description:"Benefit maximum for this time period or occurrence has been reached" },
  "CO-222": { label:"Contract Units Exceeded", category:"Coverage Limit", color:"#dc2626", icon:"🚫", description:"Exceeds the provider's contracted maximum hours, days, or units for the period; not patient specific" },
  // ── CONTRACT ──
  "CO-24": { label:"Capitation/Managed Care", category:"Contract", color:"#7c3aed", icon:"📑", description:"Charges are covered under a capitation agreement or managed care plan" },
  "CO-44": { label:"Prompt Pay Discount", category:"Contract", color:"#7c3aed", icon:"📑", description:"Prompt-pay discount" },
  "CO-45": { label:"Charge Exceeds Allowed", category:"Contract", color:"#7c3aed", icon:"📑", description:"Charge exceeds the fee schedule, maximum allowable, or contracted/legislated fee arrangement" },
  "CO-69": { label:"Day Outlier", category:"Contract", color:"#7c3aed", icon:"📑", description:"Day outlier amount" },
  "CO-74": { label:"Indirect Medical Education", category:"Contract", color:"#7c3aed", icon:"📑", description:"Indirect medical education adjustment" },
  "CO-76": { label:"Disproportionate Share", category:"Contract", color:"#7c3aed", icon:"📑", description:"Disproportionate share adjustment" },
  "CO-131": { label:"Negotiated Discount", category:"Contract", color:"#7c3aed", icon:"📑", description:"Claim-specific negotiated discount" },
  "CO-139": { label:"Funding Agreement", category:"Contract", color:"#7c3aed", icon:"📑", description:"Contracted funding agreement; subscriber is employed by the provider of services" },
  "CO-147": { label:"Negotiated Rate", category:"Contract", color:"#7c3aed", icon:"📑", description:"Provider's contracted or negotiated rate has expired or is not on file" },
  "CO-186": { label:"Level of Care Change", category:"Contract", color:"#7c3aed", icon:"📑", description:"Level of care change adjustment" },
  "CO-190": { label:"SNF Stay Included", category:"Contract", color:"#7c3aed", icon:"📑", description:"Payment is included in the allowance for a skilled nursing facility qualified stay" },
  "CO-194": { label:"Anesthesia by Surgeon", category:"Contract", color:"#7c3aed", icon:"📑", description:"Anesthesia was performed by the operating physician, assistant surgeon, or attending physician" },
  "CO-203": { label:"Reduced Service", category:"Contract", color:"#7c3aed", icon:"📑", description:"Discontinued or reduced service" },
  "CO-223": { label:"Mandated by Law", category:"Contract", color:"#7c3aed", icon:"📑", description:"Adjustment for a mandated federal, state, or local law not covered by another code" },
  "CO-225": { label:"Penalty/Interest", category:"Contract", color:"#7c3aed", icon:"📑", description:"Penalty or interest payment by the payer" },
  "CO-232": { label:"Institutional Transfer", category:"Contract", color:"#7c3aed", icon:"📑", description:"Institutional transfer amount" },
  "CO-235": { label:"Sales Tax", category:"Contract", color:"#7c3aed", icon:"📑", description:"Sales tax" },
  "CO-237": { label:"Regulatory Penalty", category:"Contract", color:"#7c3aed", icon:"📑", description:"Legislated or regulatory penalty" },
  "CO-245": { label:"Performance Withhold", category:"Contract", color:"#7c3aed", icon:"📑", description:"Provider performance program withhold" },
  "CO-249": { label:"Readmission", category:"Contract", color:"#7c3aed", icon:"📑", description:"Claim has been identified as a readmission" },
  "CO-253": { label:"Sequestration", category:"Contract", color:"#7c3aed", icon:"📑", description:"Sequestration; reduction in federal payment" },
  "CO-256": { label:"Managed Care Contract", category:"Contract", color:"#7c3aed", icon:"📑", description:"Service is not payable per the managed care contract" },
  // ── PR CODES (same CARC meaning, different group code) ──
  "PR-1": { label:"PR Deductible", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Deductible amount" },
  "PR-2": { label:"PR Coinsurance", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Coinsurance amount" },
  "PR-3": { label:"PR Copay", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Co-payment amount" },
  "PR-4": { label:"PR Modifier Inconsistent", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code is inconsistent with the modifier used" },
  "PR-5": { label:"PR POS Inconsistent", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code or type of bill is inconsistent with the place of service" },
  "PR-6": { label:"PR Inconsistent With Age", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure or revenue code is inconsistent with the patient's age" },
  "PR-26": { label:"PR Before Coverage", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Expenses were incurred prior to coverage" },
  "PR-27": { label:"PR After Coverage Ended", category:"Eligibility", color:"#0ea5e9", icon:"📅", description:"Expenses were incurred after coverage terminated" },
  "PR-49": { label:"PR Routine/Preventive", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered because it is a routine or preventive exam, or a screening procedure done with one" },
  "PR-96": { label:"PR Non-covered Charge", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered charge(s); the remark code gives the specific reason" },
  "PR-119": { label:"PR Benefit Max Reached", category:"Coverage Limit", color:"#dc2626", icon:"🚫", description:"Benefit maximum for this time period or occurrence has been reached" },
  "PR-204": { label:"PR Not Covered by Plan", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Service, equipment, or drug is not covered under the patient's current benefit plan" },
  // ── OA CODES (same CARC meaning, different group code) ──
  "OA-1": { label:"OA Deductible", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Deductible amount" },
  "OA-2": { label:"OA Coinsurance", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Coinsurance amount" },
  "OA-3": { label:"OA Copay", category:"Patient Responsibility", color:"#f59e0b", icon:"💰", description:"Co-payment amount" },
  "OA-18": { label:"OA Duplicate Claim", category:"Duplicate", color:"#f97316", icon:"🔁", description:"Exact duplicate claim or service" },
  "OA-23": { label:"OA Prior Payer Adjudication", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Impact of prior payer(s) adjudication, including payments and adjustments" },
  "OA-24": { label:"OA Capitation/Managed Care", category:"Contract", color:"#7c3aed", icon:"📑", description:"Charges are covered under a capitation agreement or managed care plan" },
  "OA-45": { label:"OA Charge Exceeds Allowed", category:"Contract", color:"#7c3aed", icon:"📑", description:"Charge exceeds the fee schedule, maximum allowable, or contracted/legislated fee arrangement" },
  "OA-96": { label:"OA Non-covered Charge", category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"Non-covered charge(s); the remark code gives the specific reason" },
  "OA-97": { label:"OA Payment Included", category:"NCCI Bundling", color:"#f97316", icon:"🔗", description:"Benefit for this service is included in the payment or allowance for another service already adjudicated" },
  "OA-109": { label:"OA Wrong Payer", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Claim or service is not covered by this payer; send it to the correct payer or contractor" },
  "OA-119": { label:"OA Benefit Max Reached", category:"Coverage Limit", color:"#dc2626", icon:"🚫", description:"Benefit maximum for this time period or occurrence has been reached" },
  "OA-125": { label:"OA Submission Error (retired)", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Submission or billing error; code retired 11/01/2013" },
  "OA-136": { label:"OA Prior Payer Rules", category:"Coordination of Benefits", color:"#06b6d4", icon:"🔄", description:"Failure to follow the prior payer's coverage rules" },
  "OA-181": { label:"OA Invalid Procedure Code", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Procedure code was invalid on the date of service" },
  "OA-197": { label:"OA Pre-cert Absent", category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Precertification, authorization, notification, or pre-treatment is absent" },
  // ── RARC / REMARK CODES ──────────────────────────────────────────────────
  // PHILOSOPHY: This dictionary contains ONLY entries verified against the X12 master list
  // at https://x12.org/codes/remittance-advice-remark-codes. Unverified or rare codes are
  // intentionally omitted — when the user enters a RARC not present here, the API receives
  // `rarcDescription: null` which triggers `rarcUnverified` in analyze.js, forcing Google
  // Search grounding to fetch the authoritative definition. A small verified core + grounded
  // fallback produces fewer hallucinations than a large dictionary with wrong entries.
  // Last X12 verification: per master list dated 3/4/2026
  //
  // ── M-series (Missing/Invalid Info, verified from X12 master) ────────────
  "M15":   { label:"Bundled Services",        category:"NCCI Bundling", color:"#f59e0b", icon:"🔗", description:"Separately billed services/tests have been bundled as they are considered components of the same procedure. Separate payment is not allowed." },
  "M20":   { label:"Missing HCPCS",           category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid HCPCS." },
  "M29":   { label:"Missing Op Note",         category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing operative note/report." },
  "M30":   { label:"Missing Path Report",     category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing pathology report." },
  "M31":   { label:"Missing Radiology Report",category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing radiology report." },
  "M44":   { label:"Missing Condition Code",  category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid condition code." },
  "M50":   { label:"Missing Revenue Code",    category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid revenue code(s)." },
  "M51":   { label:"Missing Procedure Code",  category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid procedure code(s)." },
  "M52":   { label:"Missing From DOS",        category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid 'from' date(s) of service." },
  "M53":   { label:"Missing Days/Units",      category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid days or units of service." },
  "M54":   { label:"Missing Total Charges",   category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid total charges." },
  "M56":   { label:"Missing Payer ID",        category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing/incomplete/invalid payer identifier." },
  "M59":   { label:"Missing To DOS",          category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid 'to' date(s) of service." },
  "M60":   { label:"Missing CMN",             category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing Certificate of Medical Necessity." },
  "M62":   { label:"Missing Auth Code",       category:"Auth/Referral", color:"#ec4899", icon:"🔐", description:"Missing/incomplete/invalid treatment authorization code." },
  "M64":   { label:"Missing Other Dx",        category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid other diagnosis." },
  "M67":   { label:"Missing Other Proc Code", category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid other procedure code(s)." },
  "M76":   { label:"Missing Diagnosis",       category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid diagnosis or condition." },
  "M77":   { label:"Missing/Invalid POS",     category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid/inappropriate place of service." },
  "M79":   { label:"Missing Charge",          category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid charge." },
  "M80":   { label:"Same-Session Bundled",    category:"NCCI Bundling", color:"#f59e0b", icon:"🔗", description:"Not covered when performed during the same session/date as a previously processed service for the patient." },
  "M81":   { label:"Code to Highest Specificity",category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"You are required to code to the highest level of specificity." },
  "M86":   { label:"Duplicate Procedure",     category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Service denied because payment already made for same/similar procedure within set time frame." },
  "M99":   { label:"Missing UPN",             category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid Universal Product Number/Serial Number." },
  "M115":  { label:"Non-Contract Supplier",   category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"This item is denied when provided to this patient by a non-contract or non-demonstration supplier." },
  "M119":  { label:"Missing NDC",             category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid/deactivated/withdrawn National Drug Code (NDC)." },
  "M122":  { label:"Missing Subluxation Level",category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing/incomplete/invalid level of subluxation." },
  "M123":  { label:"Missing Drug Info",       category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid name, strength, or dosage of the drug furnished." },
  "M124":  { label:"Missing DME Ownership",   category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing indication of whether the patient owns the equipment that requires the part or supply." },
  "M125":  { label:"Missing Duration of Need",category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing/incomplete/invalid information on the period of time for which the service/supply/equipment will be needed." },
  "M127":  { label:"Missing Medical Record",  category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing patient medical record for this service." },
  "M129":  { label:"Missing X-ray Indicator", category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing/incomplete/invalid indicator of x-ray availability for review." },
  "M131":  { label:"Missing Stark Form",      category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing physician financial relationship form." },
  "M133":  { label:"Purchased Test Info Missing",category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Claim did not identify who performed the purchased diagnostic test or the amount you were charged for the test." },
  "M135":  { label:"Missing Plan of Treatment",category:"Admin/Process", color:"#8b5cf6", icon:"📋", description:"Missing/incomplete/invalid plan of treatment." },
  // ── MA-series (Medicare Administrative, verified) ────────────────────────
  "MA01":  { label:"Appeal Rights",           category:"Info/Alert", color:"#64748b", icon:"ℹ️", description:"Alert: If you do not agree with what we approved for these services, you may appeal our decision." },
  "MA18":  { label:"Forwarded to Supplemental",category:"Info/Alert", color:"#64748b", icon:"ℹ️", description:"Alert: The claim information is also being forwarded to the patient's supplemental insurer." },
  "MA63":  { label:"Missing Principal Dx",    category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing/incomplete/invalid principal diagnosis." },
  // ── N-series (verified against X12 / CMS source documents) ───────────────
  "N115":  { label:"Based on LCD",            category:"Coverage Denial", color:"#dc2626", icon:"🚫", description:"This decision is based on a Local Medical Review Policy (LMRP) or Local Coverage Determination (LCD)." },
  "N657":  { label:"Use Appropriate Code",category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"This should be billed with the appropriate code for these services." },
  "N822":  { label:"Missing Procedure Modifier",category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Missing procedure modifier(s)." },
  "N823":  { label:"Invalid Procedure Modifier",category:"Coding Error", color:"#ef4444", icon:"⚠️", description:"Incomplete/Invalid procedure modifier(s)." },
};

const RARC_CODES = {
  // ANTI-HALLUCINATION DICTIONARY — VERIFIED AGAINST X12 MASTER LIST ONLY
  // ─────────────────────────────────────────────────────────────────────────
  // Every entry below has been verified against the official X12 source at
  // https://x12.org/codes/remittance-advice-remark-codes or directly-cited
  // CMS transmittal documents. Entries with unverifiable or contested meanings
  // were intentionally removed — when a removed RARC is queried, the analyze.js
  // backend detects `rarcDescription: null`, sets `rarcUnverified = true`, and
  // forces Google Search grounding to retrieve the live authoritative meaning.
  // This produces fewer hallucinations than carrying wrong entries.
  // Last X12 verification: per master list dated 3/4/2026.
  //
  // ── M-series (Missing/Invalid Info — verbatim X12 text) ──────────────────
  "M15":  { description: "Separately billed services/tests have been bundled as they are considered components of the same procedure. Separate payment is not allowed." },
  "M20":  { description: "Missing/incomplete/invalid HCPCS." },
  "M29":  { description: "Missing operative note/report." },
  "M30":  { description: "Missing pathology report." },
  "M31":  { description: "Missing radiology report." },
  "M44":  { description: "Missing/incomplete/invalid condition code." },
  "M50":  { description: "Missing/incomplete/invalid revenue code(s)." },
  "M51":  { description: "Missing/incomplete/invalid procedure code(s)." },
  "M52":  { description: "Missing/incomplete/invalid 'from' date(s) of service." },
  "M53":  { description: "Missing/incomplete/invalid days or units of service." },
  "M54":  { description: "Missing/incomplete/invalid total charges." },
  "M56":  { description: "Missing/incomplete/invalid payer identifier." },
  "M59":  { description: "Missing/incomplete/invalid 'to' date(s) of service." },
  "M60":  { description: "Missing Certificate of Medical Necessity." },
  "M62":  { description: "Missing/incomplete/invalid treatment authorization code." },
  "M64":  { description: "Missing/incomplete/invalid other diagnosis." },
  "M67":  { description: "Missing/incomplete/invalid other procedure code(s)." },
  "M76":  { description: "Missing/incomplete/invalid diagnosis or condition." },
  "M77":  { description: "Missing/incomplete/invalid/inappropriate place of service." },
  "M79":  { description: "Missing/incomplete/invalid charge." },
  "M80":  { description: "Not covered when performed during the same session/date as a previously processed service for the patient." },
  "M81":  { description: "You are required to code to the highest level of specificity." },
  "M86":  { description: "Service denied because payment already made for same/similar procedure within set time frame." },
  "M99":  { description: "Missing/incomplete/invalid Universal Product Number/Serial Number." },
  "M115": { description: "This item is denied when provided to this patient by a non-contract or non-demonstration supplier." },
  "M119": { description: "Missing/incomplete/invalid/deactivated/withdrawn National Drug Code (NDC)." },
  "M122": { description: "Missing/incomplete/invalid level of subluxation." },
  "M123": { description: "Missing/incomplete/invalid name, strength, or dosage of the drug furnished." },
  "M124": { description: "Missing indication of whether the patient owns the equipment that requires the part or supply." },
  "M125": { description: "Missing/incomplete/invalid information on the period of time for which the service/supply/equipment will be needed." },
  "M127": { description: "Missing patient medical record for this service." },
  "M129": { description: "Missing/incomplete/invalid indicator of x-ray availability for review." },
  "M131": { description: "Missing physician financial relationship form." },
  "M133": { description: "Claim did not identify who performed the purchased diagnostic test or the amount you were charged for the test." },
  "M135": { description: "Missing/incomplete/invalid plan of treatment." },
  // ── MA-series (Medicare Administrative) ──────────────────────────────────
  "MA01": { description: "Alert: If you do not agree with what we approved for these services, you may appeal our decision." },
  "MA18": { description: "Alert: The claim information is also being forwarded to the patient's supplemental insurer." },
  "MA63": { description: "Missing/incomplete/invalid principal diagnosis." },
  // ── N-series (verified) ──────────────────────────────────────────────────
  "N115": { description: "This decision is based on a Local Medical Review Policy (LMRP) or Local Coverage Determination (LCD)." },
  "N657": { description: "This should be billed with the appropriate code for these services." },
  "N822": { description: "Missing procedure modifier(s)." },
  "N823": { description: "Incomplete/Invalid procedure modifier(s)." },
};

// Denial-type routing. Keep these lists in sync with pages/api/analyze.js.
const CARC_GROUPS = {
  medNec:   ["50","167"],
  ncci:     ["97","59","231","236","B15"],
  auth:     ["15","197","198"],
  coverage: ["96","204","55","56"],
  modifier: ["4","182"],
};
const MODIFIER_RARCS = ["N56","N519","M78","N822","N823"];
const carcNumber = code => String(code || "").toUpperCase().replace(/^(CO|PR|OA|PI|CR)-/, "");

const PLACE_OF_SERVICE = {
  "11": "11 — Office",
  "12": "12 — Home",
  "21": "21 — Inpatient Hospital",
  "22": "22 — On-Campus Outpatient Hospital",
  "23": "23 — Emergency Room — Hospital",
  "24": "24 — Ambulatory Surgical Center (ASC)",
  "25": "25 — Birthing Center",
  "31": "31 — Skilled Nursing Facility (SNF)",
  "32": "32 — Nursing Facility",
  "33": "33 — Custodial Care Facility",
  "34": "34 — Hospice",
  "49": "49 — Independent Clinic",
  "50": "50 — Federally Qualified Health Center (FQHC)",
  "51": "51 — Inpatient Psychiatric Facility",
  "52": "52 — Psychiatric Partial Hospitalization",
  "53": "53 — Community Mental Health Center",
  "54": "54 — Intermediate Care Facility",
  "55": "55 — Residential Substance Abuse Treatment",
  "56": "56 — Psychiatric Residential Treatment Center",
  "57": "57 — Non-residential Substance Abuse Treatment",
  "61": "61 — Inpatient Rehabilitation Facility (IRF)",
  "62": "62 — Outpatient Rehabilitation Facility",
  "65": "65 — End-Stage Renal Disease Treatment Facility",
  "71": "71 — State/Local Public Health Clinic",
  "72": "72 — Rural Health Clinic",
  "81": "81 — Independent Laboratory",
  "99": "99 — Other",
};

const DARK = "#09111f", CARD = "#0f1929", CARD2 = "#131f33", BORDER = "#1a2d47", ACCENT = "#38bdf8";

function Tag({ label, color, onRemove }) {
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"5px 11px", borderRadius:7, background:`${color}18`, border:`1.5px solid ${color}55`, color, fontSize:12, fontWeight:700, fontFamily:"monospace", margin:"3px" }}>
      {label}
      {onRemove && <span onClick={onRemove} style={{ cursor:"pointer", opacity:0.7, fontSize:14 }}>×</span>}
    </span>
  );
}

function Section({ icon, title, items, color, note }) {
  if (!items?.length) return null;
  return (
    <div style={{ background:`${color}0d`, border:`1.5px solid ${color}30`, borderRadius:12, padding:"14px 16px", marginBottom:11 }}>
      <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:10 }}>
        <span>{icon}</span>
        <span style={{ fontSize:11, fontWeight:700, color, textTransform:"uppercase", letterSpacing:"0.08em" }}>{title}</span>
      </div>
      {items.map((item, i) => {
        const mentionsNcci = /ncci/i.test(item);
        const mentionsLcd  = /\b(lcd|ncd|local coverage|national coverage|coverage determination)\b/i.test(item);
        const cptMatches   = [...new Set(item.match(/\b\d{5}\b/g) || [])];

        const ncciQuery = cptMatches.length >= 2
          ? `NCCI edit ${cptMatches[0]} ${cptMatches[1]}`
          : cptMatches.length === 1
          ? `NCCI edit ${cptMatches[0]}`
          : null;
        const ncciHref = ncciQuery
          ? `https://www.google.com/search?q=${encodeURIComponent(ncciQuery)}`
          : "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-tools";
        const ncciLabel = cptMatches.length >= 2
          ? `🔗 Look up NCCI edit: ${cptMatches[0]} vs ${cptMatches[1]} ↗`
          : cptMatches.length === 1
          ? `🔗 Look up NCCI edits for ${cptMatches[0]} ↗`
          : "🔗 Verify in CMS NCCI Edit Tables ↗";

        const lcdHref = cptMatches.length >= 1
          ? `https://www.cms.gov/medicare-coverage-database/search.aspx?keyword=${cptMatches[0]}&keywordType=code&contractStatus=active&DocType=1&s=50&b=10&page=1`
          : "https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active";
        const lcdLabel = cptMatches.length >= 1
          ? `🏥 Look up LCD/NCD for CPT ${cptMatches[0]} ↗`
          : "🏥 Search CMS LCD/NCD Database ↗";

        return (
          <div key={i} style={{ marginBottom:8 }}>
            <div style={{ display:"flex", gap:8, alignItems:"flex-start" }}>
              <span style={{ color, fontWeight:800, fontSize:13, flexShrink:0 }}>›</span>
              <span style={{ fontSize:13, color:"#c8d8ea", lineHeight:1.65 }}>{item}</span>
            </div>
            {(mentionsNcci || mentionsLcd) && (
              <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginTop:5, marginLeft:21 }}>
                {mentionsNcci && (
                  <a href={ncciHref} target="_blank" rel="noopener noreferrer"
                    style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:5, background:"rgba(249,115,22,0.1)", border:"1px solid rgba(249,115,22,0.3)", textDecoration:"none", fontSize:11, fontWeight:700, color:"#f97316" }}>
                    {ncciLabel}
                  </a>
                )}
                {mentionsLcd && (
                  <a href={lcdHref} target="_blank" rel="noopener noreferrer"
                    style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:5, background:"rgba(220,38,38,0.1)", border:"1px solid rgba(220,38,38,0.3)", textDecoration:"none", fontSize:11, fontWeight:700, color:"#f87171" }}>
                    {lcdLabel}
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}
      {note && <p style={{ margin:"8px 0 0", fontSize:11, color:"#475569", fontStyle:"italic", borderTop:`1px solid ${color}25`, paddingTop:7 }}>{note}</p>}
    </div>
  );
}

// ── Records to send ──
// Ticks live only in this page: nothing about the patient is typed, saved or sent.
function recordsNextStep(coveredDx, payer) {
  if (payer?.negativeCode) return { color:"#f87171", title:"Ask a coder before you appeal", text:`The policy lists ${payer.negativeCode} under a not-covered or experimental heading.` };
  if (payer?.dxMismatch || payer?.dxMissing || (!payer && !coveredDx.length)) return { color:"#f59e0b", title:"You have the records. Ask a coder to check the diagnosis next", text:"The diagnosis on this claim isn't confirmed for this service. It should only change if the chart supports it." };
  if (payer) return { color:"#34d399", title:"Ready to appeal", text:"Check that this policy applied on the date of service. Then send these records with the denial (EOB) and an appeal letter that quotes the policy wording." };
  return { color:"#34d399", title:"Ready to send", text:`Check that ${coveredDx.join(" or ")} was linked to this line on the claim. If it was, appeal with these records, the denial (EOB) and a letter that quotes the policy wording. If it wasn't, ask for a corrected claim.` };
}

// Medicare screening services follow national rules, not only the local LCD. Any specialty gets the
// general card; colonoscopy has its own because its billing rules are built in.
function ScreeningCard({ screening }) {
  const { dx, highRisk, lines } = screening;
  const body = { margin:"0 0 8px", fontSize:13, color:"#c8d8ea", lineHeight:1.6 };
  if (screening.service === "GENERAL") return (
    <div style={{ background:"rgba(245,158,11,0.06)", border:"1.5px solid rgba(245,158,11,0.4)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
      <div style={{ fontSize:14, fontWeight:700, color:"#f59e0b", marginBottom:6 }}>Screening diagnosis on this claim</div>
      <p style={body}>{dx.join(", ")} {dx.length > 1 ? "are screening diagnoses" : "is a screening diagnosis"}, and no covered diagnosis was found for {lines.map(l => l.cpt).join(", ")}. Medicare covers screenings under national rules, so the local policy may not settle this denial.</p>
      <ul style={{ margin:0, paddingLeft:18, fontSize:13, color:"#c8d8ea", lineHeight:1.7 }}>
        <li>Is this service a Medicare-covered screening, and does the patient meet its age or risk rules?</li>
        <li>Has enough time passed since the last one?</li>
        <li>Was the screening code billed, not the diagnostic code? Many screenings have their own code.</li>
        <li>If symptoms or a known condition prompted it, it's diagnostic: the documented reason should be coded instead.</li>
      </ul>
      <p style={{ margin:"9px 0 0", fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>Code only what the chart supports. Check the national coverage determination (NCD) and Medicare's preventive services list.</p>
    </div>
  );
  return (
    <div style={{ background:"rgba(245,158,11,0.06)", border:"1.5px solid rgba(245,158,11,0.4)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
      <div style={{ fontSize:14, fontWeight:700, color:"#f59e0b", marginBottom:6 }}>This looks like a screening colonoscopy</div>
      <p style={body}>{dx.join(", ")} {dx.length > 1 ? "are" : "is"} for screening or cancer risk. A diagnostic colonoscopy LCD doesn't decide screening claims, so a missing diagnosis there doesn't settle this denial. Medicare's national screening rules apply.</p>
      {lines.map(l => (
        <p key={l.cpt} style={{ ...body, fontWeight:700, color:"#f8fafc" }}>
          {["G0105", "G0121"].includes(l.cpt)
            ? `${l.cpt}: this is the right type of code for a screening with no procedure. Check the frequency limit first.`
            : ["45378", "44388"].includes(l.cpt)
              ? `${l.cpt}: if this was a completed screening with no biopsy or removal, Medicare expects ${highRisk ? "G0105 (high risk)" : "G0121 (average risk) or G0105 (high risk)"} instead.`
              : l.hasPT
                ? `${l.cpt}: modifier PT is already on the line. Check the frequency limit and the diagnosis order.`
                : `${l.cpt}: modifier PT is missing. If the screening turned into this procedure, correct the claim to add PT. An appeal with records usually isn't the first step.`}
        </p>
      ))}
      <div style={{ fontSize:13, fontWeight:700, color:"#e2e8f0", margin:"10px 0 4px" }}>Check in the chart and claim</div>
      <ul style={{ margin:0, paddingLeft:18, fontSize:13, color:"#c8d8ea", lineHeight:1.7 }}>
        <li>It was ordered as a screening. If symptoms prompted it, it's diagnostic: the documented symptom or condition should be coded instead.</li>
        <li>Z12.11 is listed first for a screening, followed by the finding if the chart documents one.</li>
        <li>Date of the last screening: every 24 months for high risk, every 120 months for average risk, or 48 months after a flexible sigmoidoscopy.</li>
        <li>If it followed a positive stool test, the frequency limit may not apply. Check Medicare's modifier KX rule.</li>
      </ul>
      <p style={{ margin:"9px 0 0", fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>Code only what the chart supports. Rules: Medicare NCD 210.3 and your MAC's screening guidance.</p>
    </div>
  );
}

// Folds the general AI sections away when the CMS sections above should lead.
function Fold({ on, note = "not from the policy", children }) {
  if (!on) return <>{children}</>;
  return (
    <details style={{ marginBottom:11 }}>
      <summary style={{ padding:"12px 14px", borderRadius:10, border:"1.5px solid rgba(148,163,184,0.3)", color:"#c8d8ea", fontSize:13, fontWeight:700, cursor:"pointer", marginBottom:11 }}>
        AI analysis and general guidance <span style={{ fontWeight:400, color:"#94a3b8" }}>({note})</span>
      </summary>
      {children}
    </details>
  );
}

// Earlier surgery and never-paid codes. The biller adds the surgery here and the card updates without a new AI run.
function FollowUpSection({ f, payerName, onSurgery, ask }) {
  const [cpt, setCpt] = useState(f.surgery?.items?.map(i => i.code).join(", ") || "");
  const [date, setDate] = useState(f.surgery?.date || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const row = { fontSize:13, color:"#c8d8ea", lineHeight:1.6, marginTop:4 };
  const label = { color:"#7dd3fc", fontWeight:700 };
  const amber = "#f59e0b", list = a => a.join(" and ");
  if (!ask && !f.neverPaid.length && !f.wrongModifiers.length) return null;
  const clues = [f.code99024 && "99024, the code for a follow-up visit after surgery", f.modifiers.length > 0 && `modifier ${f.modifiers.join(", ")}, used for care after an earlier surgery`, f.remark && "remark code M144, which is about care before or after surgery"].filter(Boolean);
  const s = f.surgery, inside = s?.items?.filter(i => i.inside) || [];
  const problem = s?.problem && {
    INCOMPLETE: "Enter both the surgery's CPT and its date.",
    NO_DATE: "Enter the date of service in the form above, then run the analysis again.",
    AFTER: "That surgery was after the denied service. Enter the surgery that came before it.",
    NOT_LOADED: "The follow-up days aren't loaded yet. Look up the surgery's global days in the CMS fee schedule.",
    LOOKUP_FAILED: "The follow-up days couldn't be read this time. Try again in a minute.",
  }[s.problem];
  const verdictLine = i => i.inside === true ? `${i.code} has a ${i.period}-day follow-up period, and this service was ${s.days === -1 ? "the day before" : s.days === 0 ? "on the same day" : `${s.days} day${s.days === 1 ? "" : "s"} after`}. It's inside.`
    : i.inside === false ? (i.period === 0 ? `${i.code} has no follow-up period after the day of surgery, so it doesn't explain this denial.` : `${i.code} has a ${i.period}-day follow-up period, and this service was ${s.days === -1 ? "the day before" : `${s.days} days after`}. It's outside, so it doesn't explain this denial.`)
    : i.glob === "ZZZ" ? `${i.code} is an add-on code. Enter the main surgery it was billed with.`
    : i.glob === "MMM" ? `${i.code} is a maternity code, which has its own rules. Ask a coder.`
    : i.glob === "XXX" ? `${i.code} isn't a surgery with a follow-up period. Check for another one.`
    : i.glob === "YYY" ? `The payer sets the follow-up days for ${i.code}. Ask the payer.`
    : `${i.code} isn't in the CMS fee schedule. Check the code.`;
  async function check() {
    if (!cpt.trim() || !date) { setErr("Enter both the surgery's CPT and its date."); return; }
    setErr(""); setBusy(true);
    try { await onSurgery(cpt, date); } catch { setErr("Couldn't check it. Please try again."); }
    setBusy(false);
  }
  const field = { padding:"9px 11px", borderRadius:7, border:"1px solid rgba(148,163,184,0.35)", background:"#0a1525", color:"#e2e8f0", fontSize:14, minWidth:0, flex:"1 1 130px", boxSizing:"border-box", colorScheme:"dark" };
  return (
    <div style={{ padding:"9px 0", borderTop:"1px solid rgba(148,163,184,0.18)", marginTop:8 }}>
      {f.neverPaid.length > 0 && <div style={{ ...row, color:"#f87171", fontWeight:700 }}>Medicare never pays {list(f.neverPaid)} separately, and no modifier changes that.{/medicare/i.test(payerName || "") ? "" : " Other payers may treat it differently."}</div>}
      {f.wrongModifiers.map(w => <div key={w.code + w.modifier} style={{ ...row, color:amber }}>Modifier {w.modifier} is for {w.forVisits ? "visit codes" : "procedures"}, so it doesn't fit {w.code}. Ask a coder to check it.</div>)}
      {ask && <>
        <div style={{ fontSize:14, fontWeight:700, color:clues.length ? amber : "#7dd3fc", lineHeight:1.5, marginTop:4 }}>{clues.length ? "Check the earlier surgery" : "Did the patient have an earlier surgery?"}</div>
        <div style={row}>{clues.length ? `This claim has ${list(clues)}. The denial may be about that surgery, because its payment also covers normal follow-up care.` : "Payment for a surgery also covers normal follow-up care, for up to 90 days."}</div>
        <div style={row}><span style={label}>Search for: </span>surgery codes 10004–69990 in the 90 days before the denied service. Enter what you find:</div>
        <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:8 }}>
          <input aria-label="Earlier surgery CPT" placeholder="Surgery CPT" value={cpt} onChange={e => setCpt(e.target.value)} style={field} />
          <input aria-label="Earlier surgery date" type="date" value={date} onChange={e => setDate(e.target.value)} style={field} />
          <button onClick={check} disabled={busy} style={{ padding:"9px 14px", borderRadius:7, border:"none", background:"#38bdf8", color:"#04121f", fontSize:13, fontWeight:700, cursor:"pointer", flex:"0 0 auto" }}>{busy ? "Checking..." : "Check"}</button>
        </div>
        <p style={{ margin:"5px 0 0", fontSize:12, color:"#94a3b8", lineHeight:1.5 }}>More than one surgery that day? Separate the codes with commas.</p>
        <div aria-live="polite">
          {(err || problem) && <p style={{ ...row, color:amber }}>{err || problem}</p>}
          {!err && s?.items?.map(i => <div key={i.code} style={{ ...row, fontWeight:700, color:i.inside === false ? "#34d399" : amber }}>{verdictLine(i)}</div>)}
          {!err && clues.length > 0 && s?.items && !inside.length && s.items.every(i => i.inside === false) && <div style={row}>The claim still points to an earlier surgery, so check whether there was another one.</div>}
          {!err && inside.length > 0 && <>
            <div style={row}><span style={label}>Then: </span>Open the surgery report and the note for the denied service.</div>
            <div style={row}><span style={label}>Must show one of these: </span><ul style={{ margin:"2px 0 0", paddingLeft:18 }}>
              <li>The service was for a different problem than the surgery (coders use 79 for a procedure, 24 for a visit)</li>
              <li>It was planned at the time of the surgery, or was a bigger procedure (58)</li>
              <li>The patient had to go back to the operating room for a problem (78)</li>
              <li>A doctor from a different group or specialty did it</li>
            </ul></div>
            <div style={{ border:`1.5px solid ${amber}66`, background:`${amber}12`, borderRadius:9, padding:"10px 12px", marginTop:9, fontSize:13, color:"#c8d8ea", lineHeight:1.6 }}><span style={{ fontWeight:700, color:amber }}>Next step: </span>{f.modifiers.length ? `Modifier ${f.modifiers.join(", ")} was entered. Ask a coder whether it matches the notes. If it does, appeal with both notes. If another modifier fits, send a corrected claim. If none fits, the denial is right.` : "If the notes show one of these, ask a coder which modifier fits and send a corrected claim. If they don't, the denial is right."}</div>
          </>}
          {!err && s?.items && <p style={{ margin:"6px 0 0", fontSize:11.5, color:"#94a3b8", lineHeight:1.5 }}>Source: CMS physician fee schedule {s.release}.{/medicare/i.test(payerName || "") ? "" : " This payer can use different follow-up days."}</p>}
        </div>
      </>}
    </div>
  );
}

// Who to confirm a bundling denial with when Medicare's rules aren't the payer's own. Original Medicare needs no line.
function bundlingConfirm(payerName) {
  const p = String(payerName || "").toLowerCase(), ask = "ask which code it was included in and which policy they used.";
  const plan = /advantage|\bma\b|\bmapd\b/.test(p);
  if (/medicare/.test(p) && !plan && !/aetna|cigna|united|uhc|humana|blue|bcbs|anthem|wellcare/.test(p)) return null;
  if (!p) return { who: "the payer", text: ask };
  // Aetna's lookup covers its commercial and Medicare plans, but not its Medicaid plans.
  if (/aetna/.test(p) && !/medicaid|better health/.test(p)) return { who: payerName, text: "check this code pair with the code edit lookup on Availity. Aetna uses the CMS edits and adds its own." };
  if (plan || /medicare|medicaid/.test(p)) return { who: payerName, text: ask };
  if (/bcbs|blue ?cross|blue ?shield/.test(p)) return /texas|\btx\b|bcbstx/.test(p)
    ? { who: "BCBS Texas", text: "check this code pair in Clear Claim Connection, its free online lookup. It doesn't show every edit." }
    : { who: payerName, text: `${ask} Rules differ between BCBS plans.` };
  if (/united ?health|\buhc\b/.test(p)) return { who: "UnitedHealthcare", text: "check its CCI Editing and Rebundling policies at uhcprovider.com." };
  if (/cigna/.test(p)) return { who: "Cigna", text: "check its Modifier 59 and Modifier 25 policies. Some code pairs need the notes sent with the claim." };
  return { who: payerName, text: ask };
}

// CMS bundling result: is the denied code included in another one, and what should the biller do next?
function BundlingCard({ check, payerName, followUp, onSurgery }) {
  const [copied, setCopied] = useState("");
  const box = { background:"rgba(56,189,248,0.05)", border:"1.5px solid rgba(56,189,248,0.3)", borderRadius:11, padding:"13px 15px", marginBottom:11 };
  const row = { fontSize:13, color:"#c8d8ea", lineHeight:1.6, marginTop:4 };
  const label = { color:"#7dd3fc", fontWeight:700 };
  const title = <div style={{ fontSize:15, fontWeight:700, color:"#7dd3fc", marginBottom:4 }}>🔗 Bundling check</div>;
  const problem = {
    NO_OTHER_CODE: "Add the other codes billed on the same day, then run it again. The tool needs them to see which code this one was included in.",
    NO_CPT: "No valid CPT code was found on the denied line.",
    NOT_LOADED: "The CMS bundling edits aren't loaded yet, so the answer below comes from the AI only. Check the pair on the CMS page.",
    NOT_CONFIGURED: "The CMS bundling edits can't be reached because the Supabase URL or key is missing in Vercel. The answer below comes from the AI only.",
    LOOKUP_FAILED: "The CMS bundling edits couldn't be read this time, so the answer below comes from the AI only. Try again in a minute.",
  }[check.issue];
  const follow = followUp && <FollowUpSection f={followUp} payerName={payerName} onSurgery={onSurgery}
    ask={!followUp.neverPaid.length && !(check.results.length && check.results.every(r => r.outcome === "INCLUDED_NO_MODIFIER")) && (followUp.signal || followUp.surgery || !check.results.length || check.results.some(r => r.outcome === "NO_EDIT"))} />;
  if (problem) return <div style={box}>{title}<p style={{ ...row, color:"#f59e0b" }}>{problem}</p>{follow}</div>;

  const confirm = bundlingConfirm(payerName);
  const indicator = r => ({ 0: "0 (no modifier allowed)", 1: "1 (a modifier is allowed if the notes support it)" }[r.indicator]);
  const list = a => a.join(" and ");
  const view = r => {
    const codes = [...new Set([r.code, ...r.with])].join(" and ");
    const notes = {
      search: `${codes}, on the date of the denied service`,
      open: "Open every note for that date. Read the procedure or operative report, or the Assessment/Plan part of a visit note.",
      show: r.visit
        ? ["The visit dealt with more than the usual check before the procedure, such as a separate problem", "What was found and decided for that problem"]
        : ["A different body part, side or lesion", "Or a different time on the same day", "Or a different provider, if that provider bills separately"],
    };
    if (r.outcome === "INCLUDED_NO_MODIFIER") return { color:"#f87171", head:`${r.code} is included in ${list(r.with)}. No modifier can separate them.`,
      next:"The denial is most likely right, so an appeal is unlikely to work. Check that both codes were billed correctly. If they were, follow your write-off process. Don't bill the patient for it unless your supervisor confirms it's allowed." };
    if (r.outcome === "INCLUDED_CHECK_NOTES") return { color:"#f59e0b", head:`${r.code} is included in ${list(r.with)}, unless the notes show it was separate.`, notes,
      next:"If the notes clearly show it, ask a coder which modifier fits and send a corrected claim. If they don't, the denial is right. Never add a modifier only to get paid." };
    if (r.outcome === "MODIFIER_ON_CLAIM") return { color:"#34d399", head:`${r.code} is normally included in ${list(r.with)}, but modifier ${r.modifiers.join(", ")} was entered.`, notes,
      next:"Check that the modifier was on the claim that was sent. If it was and the notes support it, appeal with those notes. If it wasn't on the claim, ask a coder about a corrected claim." };
    if (r.outcome === "OTHER_CODE_INCLUDED") return { color:"#34d399", head:`${list(r.with)} is included in ${r.code}, not the other way around.`,
      next:"The payer may have denied the wrong code. Check which code was paid on the EOB, then ask the payer to reprocess the claim. Only one of the two is normally paid." };
    return { color:"#f59e0b", head:`CMS has no bundling edit between ${r.code} and the other codes you entered.`,
      next:"Check for an earlier surgery below. If that isn't the reason, ask the payer which code or service it was included in." };
  };
  const views = check.results.map(r => ({ r, v: view(r) }));
  const source = `CMS NCCI practitioner edits ${check.version}, checked for ${check.dateGiven ? check.date : `today (${check.date})`}`;
  async function copy() {
    const text = views.map(({ r, v }) => [`Bundling check: CPT ${r.code}`, v.head, r.reason ? `CMS reason: ${r.reason}` : "", indicator(r) ? `CMS modifier indicator: ${indicator(r)}` : "",
      ...(v.notes ? [`Search for: ${v.notes.search}`, `Then: ${v.notes.open}`, `Must show: ${v.notes.show.join("; ")}`] : []), `Next step: ${v.next}`].filter(Boolean).join("\n")).join("\n\n")
      + (followUp?.surgery?.items || []).map(i => `\n\nEarlier surgery ${i.code} on ${followUp.surgery.date}: ${i.inside === true ? `inside its ${i.period}-day follow-up period. Included unless the notes show an exception.` : i.inside === false ? "doesn't explain this denial." : "follow-up days not confirmed."}`).join("")
      + (confirm ? `\n\nConfirm with ${confirm.who}: ${confirm.text}` : "");
    try { await navigator.clipboard.writeText(`${text}\n\nSource: ${source}`); setCopied("Copied"); } catch { setCopied("Copy failed"); }
    setTimeout(() => setCopied(""), 2000);
  }
  return (
    <div style={box}>
      {title}
      {!check.dateGiven && <p style={{ ...row, color:"#f59e0b" }}>No date of service was entered, so this uses today's edits. For an older claim, enter the date and run it again.</p>}
      {views.map(({ r, v }) => (
        <div key={r.code} style={{ padding:"9px 0", borderTop:"1px solid rgba(148,163,184,0.18)", marginTop:8 }}>
          <div style={{ fontSize:14, fontWeight:700, color:v.color, lineHeight:1.5 }}>{v.head}</div>
          {r.reason && <div style={row}><span style={label}>CMS reason: </span>{r.reason}</div>}
          {indicator(r) && <div style={row}><span style={label}>CMS modifier indicator: </span>{indicator(r)}</div>}
          {r.ended.map(e => <div key={e.other + e.to} style={row}>CMS lists an edit with {e.other} from {e.from}{e.to ? ` to ${e.to}` : ""}, but it wasn't active on this date.</div>)}
          {v.notes && <>
            <div style={row}><span style={label}>Search for: </span>{v.notes.search}</div>
            <div style={row}><span style={label}>Then: </span>{v.notes.open}</div>
            <div style={row}><span style={label}>Must show: </span><ul style={{ margin:"2px 0 0", paddingLeft:18 }}>{v.notes.show.map(s => <li key={s}>{s}</li>)}</ul></div>
          </>}
          <div style={{ border:`1.5px solid ${v.color}66`, background:`${v.color}12`, borderRadius:9, padding:"10px 12px", marginTop:9, fontSize:13, color:"#c8d8ea", lineHeight:1.6 }}><span style={{ fontWeight:700, color:v.color }}>Next step: </span>{v.next}</div>
        </div>
      ))}
      {follow}
      {confirm && <div style={{ ...row, marginTop:10 }}><span style={label}>Confirm with {confirm.who}: </span>{confirm.text} <span style={{ color:"#94a3b8" }}>The result above uses Medicare's rules, and this payer can have its own.</span></div>}
      <button onClick={copy} style={{ marginTop:8, padding:"9px 13px", borderRadius:7, border:"1px solid rgba(148,163,184,0.35)", background:"transparent", color:"#c8d8ea", fontSize:13, fontWeight:700, cursor:"pointer" }}>{copied || "Copy"}</button>
      <p style={{ margin:"8px 0 0", fontSize:11.5, color:"#94a3b8", lineHeight:1.5 }}>Source: {source}. CPT is a trademark of the American Medical Association.</p>
    </div>
  );
}

function DocChecklist({ articleId, cpts, icds, coveredDx }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function load() {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/checklist", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ articleId, cpts, icds }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The checklist couldn't be loaded. Please try again.");
      setData(body);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  if (!data) return (
    <div style={{ marginBottom:11 }}>
      <button onClick={load} disabled={busy} style={{ width:"100%", padding:"12px 14px", borderRadius:10, border:"1.5px solid rgba(125,211,252,0.45)", background:"rgba(56,189,248,0.1)", color:"#7dd3fc", fontSize:13, fontWeight:700, cursor: busy ? "wait" : "pointer" }}>
        {busy ? "Reading the policy…" : "📋 Which records do I need to send?"}
      </button>
      {err && <p style={{ margin:"7px 0 0", fontSize:12, color:"#f87171" }}>{err}</p>}
    </div>
  );

  return <ChecklistView data={data} cpts={cpts} coveredDx={coveredDx} noLcd={!data.hasLcd && articleId.startsWith("A")} />;
}

function ChecklistView({ data, cpts, coveredDx = [], noLcd = false, payer = null, payerName = "", children }) {
  const [guide, setGuide] = useState(null);
  const [state, setState] = useState("loading");
  const [have, setHave] = useState({});
  const [copied, setCopied] = useState("");
  async function loadGuide(alive = () => true) {
    setState("loading");
    try {
      const res = await fetch("/api/record-guide", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ cpts, icds: data.icds, payer: payerName, items: data.items.map(({ id, kind, check, quote, need, group }) => ({ id, kind, check, quote, need, group })) }) });
      const body = await res.json();
      if (!alive()) return;
      if (!res.ok || !body.records?.length) throw new Error();
      setGuide(body); setState("ready");
    } catch { if (alive()) setState("failed"); }
  }
  useEffect(() => {
    if (!data.items.length) return;
    let on = true;
    loadGuide(() => on);
    return () => { on = false; };
  }, [data]);

  const records = guide?.records || [];
  const needed = records.filter(x => !x.onlyIf), sometimes = records.filter(x => x.onlyIf);
  const left = needed.filter(x => !have[x.name]);
  const step = left.length === 0 ? recordsNextStep(coveredDx, payer) : null;
  const shows = x => [].concat(x.mustShow);
  const ageLine = `Is the patient ${data.ageGroup}? This policy has a separate rule for that age. Ask a coder before you appeal.`;
  async function copy() {
    const line = x => `[${have[x.name] ? "x" : " "}] ${x.name}${x.onlyIf ? ` (only if ${x.onlyIf})` : ""}\n    Search for: ${x.search}\n    Then: ${x.open}${x.words?.length ? ` Words to look for: ${x.words.join(", ")}.` : ""}\n    Must show: ${shows(x).map(s => s.replace(/\.$/, "")).join("; ")}`;
    const text = [
      `Records to send: CPT ${cpts.join(", ")}`, `Policy: ${data.policies.map(p => payer && p.url ? `${p.display_id}, ${p.url}` : p.display_id).join(", ")}`, ...(data.ageGroup ? [ageLine] : []), "",
      ...records.map(line), ...(guide?.missed.length ? ["", "Also check:", ...guide.missed.map(m => `- ${m}`)] : []), ...(guide?.stop ? ["", guide.stop] : []),
      "", step ? `Next step: ${step.title}. ${step.text}` : `Still to find: ${left.map(x => x.name).join("; ")}. Ask the provider before you appeal.`,
    ].join("\n");
    try { await navigator.clipboard.writeText(text); setCopied("Copied"); } catch { setCopied("Copy failed"); }
    setTimeout(() => setCopied(""), 2000);
  }
  const row = { fontSize:13, color:"#c8d8ea", lineHeight:1.6, marginTop:3 };
  const label = { color:"#7dd3fc", fontWeight:700 };
  const renderRecord = x => (
    <div key={x.name} style={{ padding:"11px 0", borderTop:"1px solid rgba(148,163,184,0.18)" }}>
      <label style={{ display:"flex", gap:10, alignItems:"flex-start", cursor:"pointer", fontSize:14, fontWeight:700, color:"#f1f5f9", lineHeight:1.5 }}>
        <input type="checkbox" checked={!!have[x.name]} onChange={e => { const on = e.target.checked; setHave(h => ({ ...h, [x.name]: on })); }} style={{ width:20, height:20, marginTop:1, flexShrink:0, accentColor:"#34d399" }} />
        <span>{x.name}</span>
      </label>
      <div style={{ paddingLeft:30 }}>
        {x.onlyIf && <div style={{ ...row, color:"#f59e0b" }}>Only if {x.onlyIf}</div>}
        <div style={row}><span style={label}>Search for: </span>{x.search}</div>
        <div style={row}><span style={label}>Then: </span>{x.open}</div>
        {x.words?.length > 0 && <div style={row}><span style={label}>Words to look for: </span>{x.words.join(", ")}</div>}
        <div style={row}><span style={label}>Must show: </span>{shows(x).length === 1 ? shows(x)[0] : <ul style={{ margin:"2px 0 0", paddingLeft:18 }}>{shows(x).map(s => <li key={s}>{s}</li>)}</ul>}</div>
      </div>
    </div>
  );

  return (
    <div style={{ background:"rgba(56,189,248,0.05)", border:"1.5px solid rgba(56,189,248,0.3)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
      <div style={{ fontSize:15, fontWeight:700, color:"#7dd3fc", marginBottom:6 }}>📋 Send these records: CPT {cpts.join(", ")}</div>
      {children}
      {data.ageGroup && <p style={{ margin:"0 0 8px", fontSize:13, color:"#f59e0b", fontWeight:700, lineHeight:1.6 }}>⚠️ {ageLine}</p>}
      {data.items.length > 0 && state === "loading" && <p role="status" style={{ margin:"6px 0", fontSize:13, color:"#c8d8ea", lineHeight:1.6 }}>Policy found. Making your record list…</p>}
      {state === "failed" && (
        <>
          <p style={{ margin:"6px 0", fontSize:13, color:"#f59e0b", lineHeight:1.6 }}>The simple list didn't load. <button onClick={() => loadGuide()} style={{ background:"none", border:"none", padding:0, color:"#7dd3fc", fontSize:13, fontWeight:700, textDecoration:"underline", cursor:"pointer" }}>Try again</button>. Until then, this is what the policy asks for:</p>
          <ul style={{ margin:0, paddingLeft:18, fontSize:13, color:"#c8d8ea", lineHeight:1.7 }}>
            {data.items.filter(i => i.kind !== "limit").map(i => <li key={i.id}>{i.check || i.quote}{i.need > 0 ? ` (only ${i.need} of these is needed)` : ""}</li>)}
            <li>The report for the denied service (search for {cpts.join(", ")}), with the date and signature</li>
          </ul>
        </>
      )}
      {state === "ready" && (
        <>
          {needed.map(renderRecord)}
          {sometimes.map(renderRecord)}
          {guide.missed.length > 0 && (
            <div style={{ ...row, padding:"9px 0", borderTop:"1px solid rgba(148,163,184,0.18)" }}><span style={label}>Also check: </span>
              <ul style={{ margin:"2px 0 0", paddingLeft:18 }}>{guide.missed.map(m => <li key={m}>{m}</li>)}</ul>
            </div>
          )}
          {guide.stop && <p style={{ margin:"4px 0 10px", fontSize:13, color:"#f59e0b", lineHeight:1.6 }}>⚠️ {guide.stop}</p>}
          <div aria-live="polite" style={{ border:`1.5px solid ${step ? step.color : "#7dd3fc"}66`, background:`${step ? step.color : "#7dd3fc"}12`, borderRadius:9, padding:"11px 13px" }}>
            <div style={{ fontSize:14, fontWeight:700, color: step ? step.color : "#7dd3fc" }}>{step ? step.title : "Tick each record when you have it"}</div>
            <div style={{ fontSize:13, color:"#c8d8ea", lineHeight:1.6, marginTop:3 }}>{step ? step.text : "Can't find one? It may be with another provider. Ask the provider's office before you appeal."}</div>
          </div>
          {records.some(x => x.suggested) && <p style={{ margin:"8px 0 0", fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>Codes with a name in brackets help you search. If the name doesn't match the record, ask a coder.</p>}
          <button onClick={copy} style={{ marginTop:10, padding:"9px 13px", borderRadius:7, border:"1px solid rgba(148,163,184,0.35)", background:"transparent", color:"#c8d8ea", fontSize:13, fontWeight:700, cursor:"pointer" }}>{copied || "Copy list"}</button>
        </>
      )}
      <details style={{ marginTop:11 }}>
        <summary style={{ fontSize:12.5, color:"#94a3b8", cursor:"pointer" }}>Policy wording for the appeal letter</summary>
        <p style={{ margin:"6px 0", fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>
          From {data.policies.map((p, i) => (
            <span key={p.display_id}>{i > 0 && " and "}{p.url ? <a href={p.url} target="_blank" rel="noreferrer" style={{ color:"#7dd3fc" }}>{p.display_id}</a> : p.display_id}</span>
          ))}. Nothing you tick is saved or sent.{noLcd ? " No linked LCD was found, so some reasons and limits may be missing." : ""}
        </p>
        <ul style={{ margin:0, paddingLeft:18, fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>
          {data.items.map(i => <li key={i.id} style={{ marginBottom:6 }}>“{i.quote}”{payer ? "" : ` (${i.source})`}</li>)}
        </ul>
      </details>
    </div>
  );
}

// ── Commercial payers: the biller supplies the policy (link or text) ──
const PAYER_POLICY_PAGES = [
  [/aetna/i, "Aetna", "https://www.aetna.com/health-care-professionals/clinical-policy-bulletins.html"],
  [/cigna|evernorth/i, "Cigna", "https://static.cigna.com/assets/chcp/resourceLibrary/coveragePolicies/index.html"],
  [/\buhc\b|united\s*health/i, "UnitedHealthcare", "https://www.uhcprovider.com/en/policies-protocols/commercial-policies/commercial-medical-drug-policies.html"],
  [/humana/i, "Humana", "https://mcp.humana.com/tad/TAD_New/Home.aspx"],
  [/anthem/i, "Anthem", "https://www.anthem.com/provider/policies/clinical-guidelines/search"],
  [/(bcbs|blue\s*cross).*(\btx\b|texas)|bcbstx/i, "BCBS of Texas", "https://www.bcbstx.com/provider/standards/standards-requirements/manual"],
  [/(bcbs|blue\s*cross).*(\bil\b|illinois)|bcbsil/i, "BCBS of Illinois", "https://medicalpolicy.bcbsil.com"],
  [/(bcbs|blue\s*cross).*(\bok\b|oklahoma)|bcbsok/i, "BCBS of Oklahoma", "https://medicalpolicy.bcbsok.com"],
  [/(bcbs|blue\s*cross).*(\bnc\b|north carolina)|bcbsnc/i, "Blue Cross NC", "https://www.bluecrossnc.com/providers/policies-guidelines-codes"],
  [/(bcbs|blue\s*cross).*(\bmi\b|michigan)|bcbsm\b/i, "BCBS of Michigan", "https://www.bcbsm.com/providers/mpradmin/"],
];

function CodeLine({ c, label }) {
  const bad = c.under.some(u => u.negative), good = c.listed && !bad;
  return (
    <div style={{ fontSize:12.5, lineHeight:1.6, marginBottom:5, color: bad ? "#f87171" : good ? "#34d399" : "#f59e0b" }}>
      <strong>{label} {c.code}:</strong> {c.listed ? (c.how === "range" ? "inside a code range in this policy" : "found in this policy") : "not found in this policy"}
      {c.under.map(u => <div key={u.text} style={{ color: u.negative ? "#f87171" : "#94a3b8", fontSize:12 }}>Under: “{u.text}”</div>)}
    </div>
  );
}

function PayerPolicyCheck({ payerName, cpts, icds }) {
  const [input, setInput] = useState("");
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const page = PAYER_POLICY_PAGES.find(([re]) => re.test(payerName || ""));
  const isBlue = /bcbs|blue\s*(cross|shield)/i.test(payerName || "");

  async function load() {
    if (!input.trim()) { setErr("Paste the policy link or its text first."); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/payer-policy", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ policy: input.trim(), payer: payerName, cpts, icds }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The policy couldn't be read. Try again, or paste its text instead.");
      setData(body);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  if (data) {
    const negative = [...data.cptCheck, ...data.icdCheck].find(c => c.listed && c.under.length > 0 && c.under.every(u => u.negative));
    const payer = { negativeCode: negative?.code || null, dxMismatch: data.diagnosisFits === "no", dxMissing: data.hasIcdList && data.icdCheck.length > 0 && !data.icdCheck.some(c => c.listed) };
    return (
      <>
        <ChecklistView data={data} cpts={cpts} payer={payer} payerName={payerName}>
          <div style={{ marginBottom:8 }}>
            {!data.appliesToCodes && <p style={{ margin:"0 0 6px", fontSize:13, color:"#f87171", fontWeight:700, lineHeight:1.6 }}>This policy looks like it's for a different service. Check you have the right one.</p>}
            {data.cptCheck.filter(c => !c.listed || c.under.some(u => u.negative)).map(c => <CodeLine key={c.code} c={c} label="CPT" />)}
            {data.icdCheck.filter(c => (data.hasIcdList && !c.listed) || c.under.some(u => u.negative)).map(c => <CodeLine key={c.code} c={c} label="ICD-10" />)}
            {data.diagnosisFits === "no" && <p style={{ margin:"0 0 6px", fontSize:13, color:"#f59e0b", fontWeight:700, lineHeight:1.6 }}>{icds.join(", ")} looks like a different condition. {data.policyCondition ? `This policy covers the service for: ${data.policyCondition}. ` : ""}Ask a coder to check it against the chart.</p>}
            <p style={{ margin:0, fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>Policy: {data.policies[0].display_id}. {data.dates.length ? `${data.dates.find(d => /effective/i.test(d)) || data.dates[0]}.` : "No effective date found."}</p>
            {data.ended && <p style={{ margin:"6px 0 0", fontSize:13, color:"#f59e0b", fontWeight:700, lineHeight:1.6 }}>This is an old version. It ended on {data.ended}. Use it only if the date of service was on or before that day. Otherwise paste the current policy.</p>}
          </div>
          {data.items.length === 0 && <p style={{ margin:"0 0 10px", fontSize:12.5, color:"#f59e0b", lineHeight:1.6 }}>No criteria for these codes were found in this policy. Check that it's the right one.</p>}
        </ChecklistView>
        <button onClick={() => { setData(null); setErr(""); }} style={{ margin:"0 0 11px", padding:"8px 12px", borderRadius:7, border:"1px solid rgba(148,163,184,0.35)", background:"transparent", color:"#c8d8ea", fontSize:12, fontWeight:700, cursor:"pointer" }}>Use a different policy</button>
      </>
    );
  }
  return (
    <div style={{ background:"rgba(56,189,248,0.05)", border:"1.5px solid rgba(56,189,248,0.3)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
      <label htmlFor="payer-policy" style={{ display:"block", fontSize:14, fontWeight:700, color:"#7dd3fc", marginBottom:4 }}>📋 Check the chart against {payerName ? `${payerName}'s` : "the payer's"} policy</label>
      <p style={{ margin:"0 0 9px", fontSize:12.5, color:"#94a3b8", lineHeight:1.6 }}>
        Paste the link to the medical policy for CPT {cpts.join(", ")}. If the link doesn't work, paste the policy's text. Policy text only, no patient details.
        {page && <> <a href={page[2]} target="_blank" rel="noreferrer" style={{ color:"#7dd3fc" }}>Find it on the {page[1]} site ↗</a></>}
        {isBlue && !page && " Each Blue plan has its own policies, so use the one for the plan on the patient's card."}
      </p>
      <p style={{ margin:"0 0 9px", fontSize:12, color:"#94a3b8", lineHeight:1.6 }}>Is this a Medicare plan? Add the word Medicare and the state to the payer name, then analyze again.</p>
      <textarea id="payer-policy" value={input} onChange={e => setInput(e.target.value)} rows={3} placeholder="https://…  or the policy text"
        style={{ width:"100%", boxSizing:"border-box", padding:"10px 12px", borderRadius:8, border:"1px solid rgba(148,163,184,0.35)", background:"#0b1628", color:"#e2e8f0", fontSize:13, fontFamily:"inherit", resize:"vertical" }} />
      {err && <p role="alert" style={{ margin:"7px 0 0", fontSize:12.5, color:"#f87171", lineHeight:1.6 }}>{err}</p>}
      <button onClick={load} disabled={busy} style={{ marginTop:9, width:"100%", padding:"12px 14px", borderRadius:10, border:"1.5px solid rgba(125,211,252,0.45)", background:"rgba(56,189,248,0.1)", color:"#7dd3fc", fontSize:13, fontWeight:700, cursor: busy ? "wait" : "pointer" }}>
        {busy ? "Reading the policy… this can take up to a minute" : "Build the checklist"}
      </button>
    </div>
  );
}

export default function DenialAnalyzer() {
  const [denialCode, setDenialCode]       = useState("");
  const [denialSearch, setDenialSearch]   = useState("");
  const [billedLines, setBilledLines]     = useState([]);
  const [deniedLines, setDeniedLines]     = useState([]);
  const [inputVal, setInputVal]           = useState("");
  const [mode, setMode]                   = useState("billed");
  const [additionalContext, setAdditionalContext] = useState("");
  const [rarcCode, setRarcCode]           = useState("");
  const [icd10Codes, setIcd10Codes]       = useState("");
  const [payerName, setPayerName]         = useState("");
  const [placeOfService, setPlaceOfService] = useState("");
  const [dateOfService, setDateOfService] = useState("");
  const [result, setResult]               = useState(null);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState("");
  const [showDropdown, setShowDropdown]   = useState(false);
  // ── NEW: loading stage for cycling messages ────────────────────────────────
  const [loadingStage, setLoadingStage]   = useState(0);

  const inputRef  = useRef(null);
  const resultRef = useRef(null);

  // ── Cycle loading stage every 3.5s while loading ──────────────────────────
  useEffect(() => {
    if (!loading) { setLoadingStage(0); return; }
    const t = setInterval(() => setLoadingStage(s => (s + 1) % 3), 3500);
    return () => clearInterval(t);
  }, [loading]);

  // Bundling edits change every quarter, so only these denials ask for the date of service.
  const askDate = [...CARC_GROUPS.ncci, "234"].includes(carcNumber(denialCode)) || rarcCode.trim().toUpperCase() === "M15";
  const selectedCode   = DENIAL_CODES[denialCode.toUpperCase()] || null;
  const filteredCodes  = denialSearch.length >= 1
    ? Object.entries(DENIAL_CODES).filter(([k, v]) =>
        k.toLowerCase().includes(denialSearch.toLowerCase()) ||
        v.label.toLowerCase().includes(denialSearch.toLowerCase()) ||
        v.description.toLowerCase().includes(denialSearch.toLowerCase()) ||
        v.category.toLowerCase().includes(denialSearch.toLowerCase())
      ).slice(0, 12)
    : [];

  // Allow any denial code that isn't in the dictionary to be used as a custom code (AI-analyzed).
  const typedCode = denialSearch.trim().toUpperCase();
  const looksLikeCustomCode =
    !DENIAL_CODES[typedCode] &&
    typedCode.length >= 2 &&
    /^([A-Z]{2}-)?[A-Z]?\d{1,3}[A-Z]?$/.test(typedCode);

  // One line: CPT, then up to 4 modifiers, then a diagnosis. Hyphens, spaces and commas all work.
  // Anything that isn't understood gives a message, so nothing is dropped silently.
  function parseEntry(raw) {
    const [cpt, ...rest] = raw.toUpperCase().split(/[\s,;\-\u2010-\u2015]+/).filter(Boolean);
    if (!cpt || (!/^\d{4,5}[A-Z0-9]?$/.test(cpt) && !/^[A-Z]\d{2}/.test(cpt)))
      return { error: "Start with the CPT, then the modifiers, then the diagnosis. Example: 99213-25 E11.9" };
    const modifiers = [], dxs = [];
    for (const x of rest) {
      if (/^[A-Z0-9]{2}$/.test(x)) modifiers.push(x);
      else if (/^(\d{5}|\d{4}[A-Z]|[A-Z]\d{4})$/.test(x) && !/^[A-Z]\d{4}$/.test(x)) return { error: `Add one CPT at a time. Add ${cpt} first, then ${x}.` };
      else if (/^[A-Z]\d[A-Z0-9](\.?[A-Z0-9]{1,4})?$/.test(x)) dxs.push(x);
      else return { error: `"${x}" wasn't recognized. A modifier has 2 characters, like 59 or RT.` };
    }
    if (modifiers.length > 4) return { error: "A claim line can have up to 4 modifiers." };
    if (dxs.length > 1) return { error: "Add one diagnosis here. Put the others in the ICD-10 box below." };
    return { cpt, modifier: modifiers.join("-"), modifiers, dx: dxs[0] || "", id: Date.now() + Math.random() };
  }

  function handleAdd() {
    setError("");
    if (!inputVal.trim()) return;
    const parsed = parseEntry(inputVal);
    if (parsed.error) { setError(parsed.error); return; }
    if (mode === "billed") setBilledLines(l => [...l, parsed]);
    else setDeniedLines(l => [...l, parsed]);
    setInputVal("");
    inputRef.current?.focus();
  }

  async function runAnalysis() {
    setError("");
    if (!denialCode)          { setError("Please select a denial code first."); return; }
    if (deniedLines.length === 0) { setError("Please add at least one denied CPT code."); return; }
    setLoading(true);
    setResult(null);

    const codeInfo   = DENIAL_CODES[denialCode.toUpperCase()];
    const billedStr  = billedLines.length > 0
      ? billedLines.map(l => `${l.cpt}${l.modifier ? "-" + l.modifier : ""}${l.dx ? " [" + l.dx + "]" : ""}`).join(", ")
      : "Not provided";
    const deniedStr  = deniedLines.map(l => `${l.cpt}${l.modifier ? "-" + l.modifier : ""}${l.dx ? " [" + l.dx + "]" : ""}`).join(", ");

    // Structured modifier summary so the AI reliably sees every modifier on every line.
    const modLine = (label, lines) => lines
      .filter(l => l.modifiers?.length)
      .map(l => `${label} ${l.cpt}: ${l.modifiers.join(", ")}`);
    const modifierDetail = [...modLine("Denied", deniedLines), ...modLine("Billed", billedLines)].join(" | ") || null;

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          denialCode,
          denialCategory:   codeInfo?.category,
          denialDescription: codeInfo?.description,
          billedStr,
          deniedStr,
          additionalContext,
          rarcCode:        rarcCode.trim().toUpperCase() || null,
          rarcDescription: rarcCode.trim() ? (RARC_CODES[rarcCode.trim().toUpperCase()]?.description || null) : null,
          icd10Codes:      icd10Codes.trim() || null,
          payerName:       payerName.trim() || null,
          placeOfService:  placeOfService || null,
          modifierDetail,
          dateOfService:   askDate ? dateOfService || null : null,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed");
      setResult({ ai: data, codeInfo, denialCode, rarcCode: rarcCode.trim().toUpperCase() || null, payerName: payerName.trim(), claim: { billedStr, deniedStr, dateOfService: askDate ? dateOfService || null : null } });
    } catch (err) {
      setError(err.message || "Analysis failed. Please try again.");
    }

    setLoading(false);
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }

  // Adds an earlier surgery to a bundling result. Only the CMS check runs again, not the AI.
  async function checkSurgery(surgeryCpt, surgeryDate) {
    const at = result;
    const r = await fetch("/api/followup", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({
      ...at.claim, carc: carcNumber(at.denialCode), rarc: at.rarcCode, surgeryCpt, surgeryDate, bundlingCheck: at.ai.bundlingCheck, ai: at.ai.aiVerdict, sourced: at.ai.wasGrounded }) });
    if (!r.ok) throw new Error("follow-up check failed");
    const update = await r.json();
    setResult(now => (now === at ? { ...at, ai: { ...at.ai, ...update } } : now));
  }

  function reset() {
    setDenialCode(""); setDenialSearch(""); setBilledLines([]); setDeniedLines([]);
    setInputVal(""); setResult(null); setError(""); setAdditionalContext(""); setMode("billed");
    setRarcCode(""); setIcd10Codes(""); setPayerName(""); setPlaceOfService(""); setDateOfService("");
  }

  const ai          = result?.ai;
  const isFalse     = ai?.verdict === "FALSE" || ai?.verdict === "LIKELY_FALSE";
  const isTrue      = ai?.verdict === "TRUE"  || ai?.verdict === "LIKELY_TRUE";
  const isUncertain = ai?.verdict === "CANNOT_DETERMINE";
  // Medicare medical necessity with CMS data: the CMS sections lead and the AI sections fold away.
  const screening = ai?.coverageCheck?.screening || null;
  // Medical necessity denial from a payer that isn't Medicare: ask for the payer's own policy.
  const payerPolicyBox = CARC_GROUPS.medNec.includes(carcNumber(result?.denialCode)) && ai?.coverageCheck?.issue === "NOT_MEDICARE" && !!ai.coverageCheck.cpt;
  const cmsLeads = CARC_GROUPS.medNec.includes(carcNumber(result?.denialCode)) && (ai?.coverageCheck?.matches?.length > 0 || screening?.service === "COLONOSCOPY");
  // The CMS data decides the headline, or the AI does and its sources are shown right below it.
  const bundlingLeads = !!ai?.bundlingHeadline;
  const aiLeads = !!ai?.bundlingCheck && !ai.bundlingHeadline;
  const sourcesCard = ai?.sources?.length > 0 && (
<div style={{ background:"rgba(56,189,248,0.04)", border:"1.5px solid rgba(56,189,248,0.2)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:ACCENT, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:10 }}>
                      🌐 Sources Used by AI — Verify Manually
                    </div>
                    <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                      {ai.sources.map((s, i) => (
                        <a key={i} href={s.url} target="_blank" rel="noopener noreferrer"
                          style={{ display:"flex", alignItems:"flex-start", gap:9, padding:"8px 11px", borderRadius:8, background:"rgba(14,116,144,0.08)", border:"1px solid rgba(14,116,144,0.25)", textDecoration:"none" }}>
                          <span style={{ fontSize:14, marginTop:1, flexShrink:0 }}>📄</span>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:12, fontWeight:700, color:ACCENT, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{s.title}</div>
                            <div style={{ fontSize:10, color:"#3a5a7a", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{s.url}</div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
  );
  // Bundling results decided by the CMS data get plain-language headlines. With a modifier allowed but none
  // entered, the answer is in the notes, so there is no verdict or score.
  const plain = { NOTES: { icon:"🔍", label:"CHECK THE NOTES FIRST", color:"#f59e0b" }, RIGHT: { icon:"❌", label:"THE DENIAL LOOKS RIGHT", color:"#f87171" }, WRONG: { icon:"✅", label:"THE DENIAL LOOKS WRONG", color:"#86efac" },
    SURGERY: { icon:"🔍", label:"CHECK THE EARLIER SURGERY FIRST", color:"#f59e0b" }, PAYER: { icon:"❓", label:"ASK THE PAYER FIRST", color:"#f59e0b" } }[ai?.bundlingHeadline];
  const vc = plain ? plain.color : ai?.verdict === "FALSE" ? "#22c55e" : ai?.verdict === "LIKELY_FALSE" ? "#86efac" : ai?.verdict === "TRUE" ? "#ef4444" : ai?.verdict === "LIKELY_TRUE" ? "#f59e0b" : "#94a3b8";
  const vl = plain ? plain.label : ai?.verdict === "TRUE" ? "TRUE DENIAL" : ai?.verdict === "FALSE" ? "FALSE DENIAL" : ai?.verdict === "LIKELY_TRUE" ? "LIKELY TRUE DENIAL" : ai?.verdict === "LIKELY_FALSE" ? "LIKELY FALSE DENIAL" : "CANNOT DETERMINE";
  const vi = plain ? plain.icon : isFalse ? "✅" : isTrue ? "❌" : isUncertain ? "❓" : "⚠️";

  return (
    <>
      <Head>
        <title>Medical Billing Denial Analyzer</title>
        <meta name="description" content="AI-powered medical billing denial analyzer covering all CARC and RARC codes." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div style={{ minHeight:"100vh", background:DARK, fontFamily:"'Segoe UI',system-ui,sans-serif", padding:"20px 14px 48px" }}>
        <div style={{ maxWidth:800, margin:"0 auto" }}>

          <div style={{ textAlign:"center", marginBottom:24 }}>
            <div style={{ display:"inline-flex", alignItems:"center", gap:7, background:"rgba(56,189,248,0.08)", border:"1px solid rgba(56,189,248,0.2)", borderRadius:999, padding:"4px 14px", marginBottom:12 }}>
              <span style={{ width:6, height:6, borderRadius:"50%", background:ACCENT, display:"inline-block" }}/>
              <span style={{ fontSize:11, color:ACCENT, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase" }}>AI-Powered · All CARC &amp; RARC Codes</span>
            </div>
            <h1 style={{ margin:"0 0 6px", fontSize:28, fontWeight:800, color:"#e8f4ff", letterSpacing:"-0.02em" }}>
              Medical Billing Denial <span style={{ color:ACCENT }}>Analyzer</span>
            </h1>
            <p style={{ margin:0, color:"#4a6a8a", fontSize:13, maxWidth:460, marginLeft:"auto", marginRight:"auto" }}>
              Select any denial code · Enter CPT codes · Get instant AI verdict with exact next steps
            </p>
          </div>

          <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:16, padding:"20px", marginBottom:12 }}>

            {/* ── STEP 1: DENIAL CODE ── */}
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:ACCENT, color:DARK, borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>1</span>
                Denial Code (CARC or RARC)
              </div>
              <div style={{ position:"relative" }}>
                <input value={denialSearch}
                  onChange={e => { setDenialSearch(e.target.value); setShowDropdown(true); }}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                  placeholder="Type code or keyword... e.g. CO-59, PR-1, OA-45, N95, auth, timely, duplicate"
                  style={{ width:"100%", padding:"10px 13px", borderRadius:8, border:`2px solid ${selectedCode ? selectedCode.color+"60" : BORDER}`, background:"#0a1525", color:"#d0e8ff", fontSize:13, fontFamily:"monospace", outline:"none", boxSizing:"border-box" }}
                />
                {showDropdown && (filteredCodes.length > 0 || looksLikeCustomCode) && (
                  <div style={{ position:"absolute", top:"calc(100% + 4px)", left:0, right:0, background:CARD2, border:`1px solid ${BORDER}`, borderRadius:10, zIndex:200, boxShadow:"0 16px 40px rgba(0,0,0,0.6)", maxHeight:260, overflowY:"auto" }}>
                    {filteredCodes.map(([key, val]) => (
                      <div key={key}
                        onClick={() => { setDenialCode(key); setDenialSearch(`${key} — ${val.label}`); setShowDropdown(false); }}
                        style={{ padding:"9px 13px", cursor:"pointer", display:"flex", alignItems:"center", gap:9, borderBottom:`1px solid ${BORDER}` }}
                        onMouseEnter={e => e.currentTarget.style.background = "#1a2d47"}
                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <span style={{ fontSize:14, flexShrink:0 }}>{val.icon}</span>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                            <span style={{ fontFamily:"monospace", fontWeight:700, fontSize:12, color:val.color }}>{key}</span>
                            <span style={{ fontSize:12, color:"#c8d8ea" }}>{val.label}</span>
                          </div>
                          <div style={{ fontSize:11, color:"#3a5a7a", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{val.description}</div>
                        </div>
                        <span style={{ fontSize:10, color:val.color, background:`${val.color}15`, borderRadius:4, padding:"2px 6px", fontWeight:700, flexShrink:0, whiteSpace:"nowrap" }}>{val.category}</span>
                      </div>
                    ))}
                    {looksLikeCustomCode && (
                      <div
                        onClick={() => { setDenialCode(typedCode); setDenialSearch(typedCode); setShowDropdown(false); }}
                        style={{ padding:"9px 13px", cursor:"pointer", display:"flex", alignItems:"center", gap:9 }}
                        onMouseEnter={e => e.currentTarget.style.background = "#1a2d47"}
                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <span style={{ fontSize:14, flexShrink:0 }}>✨</span>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                            <span style={{ fontFamily:"monospace", fontWeight:700, fontSize:12, color:ACCENT }}>{typedCode}</span>
                            <span style={{ fontSize:12, color:"#c8d8ea" }}>Use as custom code</span>
                          </div>
                          <div style={{ fontSize:11, color:"#3a5a7a" }}>Not in dictionary — the AI will define and analyze it</div>
                        </div>
                        <span style={{ fontSize:10, color:ACCENT, background:`${ACCENT}15`, borderRadius:4, padding:"2px 6px", fontWeight:700, flexShrink:0, whiteSpace:"nowrap" }}>Custom</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {!selectedCode && denialCode && (
                <div style={{ marginTop:8, display:"flex", alignItems:"center", gap:9, padding:"8px 13px", borderRadius:8, background:`${ACCENT}10`, border:`1.5px solid ${ACCENT}40` }}>
                  <span style={{ fontSize:18 }}>✨</span>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7, flexWrap:"wrap" }}>
                      <span style={{ fontFamily:"monospace", fontWeight:800, fontSize:13, color:ACCENT }}>{denialCode}</span>
                      <span style={{ fontSize:13, color:"#c8d8ea", fontWeight:600 }}>Custom code</span>
                      <span style={{ fontSize:10, color:ACCENT, background:`${ACCENT}20`, borderRadius:4, padding:"2px 7px", fontWeight:700 }}>AI-defined</span>
                    </div>
                    <div style={{ fontSize:11, color:"#4a6a8a", marginTop:2 }}>Not in the local dictionary — its official meaning will be resolved by AI in the analysis</div>
                  </div>
                  <button onClick={() => { setDenialCode(""); setDenialSearch(""); }} style={{ background:"none", border:"none", color:"#3a5a7a", cursor:"pointer", fontSize:16 }}>×</button>
                </div>
              )}
              {selectedCode && (
                <div style={{ marginTop:8, display:"flex", alignItems:"center", gap:9, padding:"8px 13px", borderRadius:8, background:`${selectedCode.color}10`, border:`1.5px solid ${selectedCode.color}40` }}>
                  <span style={{ fontSize:18 }}>{selectedCode.icon}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7, flexWrap:"wrap" }}>
                      <span style={{ fontFamily:"monospace", fontWeight:800, fontSize:13, color:selectedCode.color }}>{denialCode}</span>
                      <span style={{ fontSize:13, color:"#c8d8ea", fontWeight:600 }}>{selectedCode.label}</span>
                      <span style={{ fontSize:10, color:selectedCode.color, background:`${selectedCode.color}20`, borderRadius:4, padding:"2px 7px", fontWeight:700 }}>{selectedCode.category}</span>
                    </div>
                    <div style={{ fontSize:11, color:"#4a6a8a", marginTop:2 }}>{selectedCode.description}</div>
                  </div>
                  <button onClick={() => { setDenialCode(""); setDenialSearch(""); }} style={{ background:"none", border:"none", color:"#3a5a7a", cursor:"pointer", fontSize:16 }}>×</button>
                </div>
              )}
            </div>

            {/* ── STEP 2: CPT CODES ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:ACCENT, color:DARK, borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>2</span>
                CPT Codes
              </div>
              <div style={{ display:"flex", gap:7, marginBottom:10 }}>
                {[["billed","✓ Billed CPTs","All codes on the claim"],["denied","✗ Denied CPT(s)","Codes that got this denial"]].map(([m,lbl,hint]) => (
                  <button key={m} onClick={() => setMode(m)}
                    style={{ flex:1, padding:"8px 12px", borderRadius:8, border:`2px solid ${mode===m?(m==="denied"?"rgba(239,68,68,0.5)":ACCENT+"80"):BORDER}`, background:mode===m?(m==="denied"?"rgba(239,68,68,0.08)":"rgba(56,189,248,0.06)"):"transparent", cursor:"pointer", textAlign:"left" }}>
                    <div style={{ fontSize:12, fontWeight:700, color:mode===m?(m==="denied"?"#f87171":ACCENT):"#3a5a7a" }}>{lbl}</div>
                    <div style={{ fontSize:11, color:"#2a4a6a" }}>{hint}</div>
                  </button>
                ))}
              </div>
              <div style={{ display:"flex", gap:8 }}>
                <input ref={inputRef} value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleAdd()}
                  placeholder={mode === "billed" ? "e.g. 99213-25 or 73030-26-RT" : "e.g. 11042-59 or 73030-26-RT"}
                  style={{ flex:1, padding:"10px 12px", borderRadius:8, border:`2px solid ${BORDER}`, background:"#0a1525", color:"#d0e8ff", fontSize:13, fontFamily:"monospace", outline:"none", boxSizing:"border-box" }}
                />
                <button onClick={handleAdd}
                  style={{ padding:"10px 16px", borderRadius:8, border:"none", background:mode==="denied"?"rgba(239,68,68,0.15)":"rgba(56,189,248,0.12)", color:mode==="denied"?"#f87171":ACCENT, fontSize:12, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>
                  {mode === "billed" ? "+ Billed" : "+ Denied"}
                </button>
              </div>
              <div style={{ fontSize:12, color:"#94a3b8", marginTop:5, lineHeight:1.5 }}>One CPT at a time. More than one modifier: 73030-26-RT. Diagnosis last: 99213-25 E11.9</div>
              {error && <div style={{ marginTop:7, fontSize:12, color:"#f87171", background:"rgba(239,68,68,0.07)", border:"1px solid rgba(239,68,68,0.2)", borderRadius:7, padding:"6px 11px" }}>{error}</div>}
            </div>

            {(billedLines.length > 0 || deniedLines.length > 0) && (
              <div style={{ borderTop:`1px solid ${BORDER}`, paddingTop:11, marginBottom:12 }}>
                {billedLines.length > 0 && (
                  <div style={{ marginBottom:7 }}>
                    <span style={{ fontSize:10, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.07em", display:"block", marginBottom:4 }}>Billed ({billedLines.length})</span>
                    {billedLines.map(l => (
                      <Tag key={l.id} color="#38bdf8"
                        label={`${l.cpt}${l.modifier?"-"+l.modifier:""}${l.dx?" ["+l.dx+"]":""}`}
                        onRemove={() => setBilledLines(ls => ls.filter(x => x.id !== l.id))} />
                    ))}
                  </div>
                )}
                {deniedLines.length > 0 && (
                  <div>
                    <span style={{ fontSize:10, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.07em", display:"block", marginBottom:4 }}>Denied ({deniedLines.length})</span>
                    {deniedLines.map(l => (
                      <Tag key={l.id} color="#f87171"
                        label={`${l.cpt}${l.modifier?"-"+l.modifier:""}${l.dx?" ["+l.dx+"]":""}`}
                        onRemove={() => setDeniedLines(ls => ls.filter(x => x.id !== l.id))} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 3: PAYER NAME ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:6, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:"#1a2d47", color:"#3a5a7a", borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>3</span>
                Payer Name
                <span style={{ fontWeight:400, color:"#2a4a6a", textTransform:"none", fontSize:11 }}>(recommended — required for auth &amp; coverage denial grounding)</span>
              </div>
              <input
                value={payerName}
                onChange={e => setPayerName(e.target.value)}
                placeholder="e.g. Aetna, UnitedHealthcare, BCBS, Medicare of Georgia, Humana Medicare Advantage..."
                style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:`2px solid ${BORDER}`, background:"#0a1525", color:"#8a9baa", fontSize:13, outline:"none", boxSizing:"border-box" }}
              />
            </div>

            {/* ── STEP 4: RARC CODE ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:6, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:"#1a2d47", color:"#3a5a7a", borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>4</span>
                RARC / Remark Code
                <span style={{ fontWeight:400, color:"#2a4a6a", textTransform:"none", fontSize:11 }}>(optional — e.g. M76, N115)</span>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"flex-start" }}>
                <input
                  value={rarcCode}
                  onChange={e => setRarcCode(e.target.value)}
                  placeholder="e.g. M76"
                  style={{ width:110, padding:"9px 12px", borderRadius:8, border:`2px solid ${BORDER}`, background:"#0a1525", color:"#8a9baa", fontSize:13, outline:"none", boxSizing:"border-box", textTransform:"uppercase" }}
                />
                {rarcCode && RARC_CODES[rarcCode.trim().toUpperCase()] && (
                  <div style={{ flex:1, padding:"8px 12px", borderRadius:8, background:"rgba(139,92,246,0.08)", border:"1.5px solid rgba(139,92,246,0.25)", fontSize:12, color:"#c4b5fd", lineHeight:1.5 }}>
                    <span style={{ fontWeight:700, color:"#a78bfa" }}>{rarcCode.trim().toUpperCase()}: </span>
                    {RARC_CODES[rarcCode.trim().toUpperCase()].description}
                  </div>
                )}
                {rarcCode && !RARC_CODES[rarcCode.trim().toUpperCase()] && (
                  <div style={{ flex:1, padding:"8px 12px", borderRadius:8, background:"rgba(100,116,139,0.08)", border:"1.5px solid rgba(100,116,139,0.2)", fontSize:12, color:"#64748b", lineHeight:1.5 }}>
                    Code not in local dictionary — its official meaning will be resolved by AI in the analysis
                  </div>
                )}
              </div>
            </div>

            {/* ── STEP 5: ICD-10 DIAGNOSIS CODES ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:6, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:"#1a2d47", color:"#3a5a7a", borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>5</span>
                ICD-10 Diagnosis Code(s)
                <span style={{ fontWeight:400, color:"#2a4a6a", textTransform:"none", fontSize:11 }}>(recommended for medical necessity &amp; coverage denials)</span>
              </div>
              <input
                value={icd10Codes}
                onChange={e => setIcd10Codes(e.target.value)}
                placeholder="e.g. E11.9, M17.11, H25.11"
                style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:`2px solid ${BORDER}`, background:"#0a1525", color:"#8a9baa", fontSize:13, outline:"none", boxSizing:"border-box", textTransform:"uppercase" }}
              />
            </div>

            {/* ── STEP 6: PLACE OF SERVICE ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:6, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:"#1a2d47", color:"#3a5a7a", borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>6</span>
                Place of Service
                <span style={{ fontWeight:400, color:"#2a4a6a", textTransform:"none", fontSize:11 }}>(recommended — improves auth &amp; medical necessity verdicts)</span>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <select
                  value={placeOfService}
                  onChange={e => setPlaceOfService(e.target.value)}
                  style={{ flex:1, padding:"9px 12px", borderRadius:8, border:`2px solid ${placeOfService ? "#38bdf8" : BORDER}`, background:"#0a1525", color: placeOfService ? "#e2e8f0" : "#3a5a7a", fontSize:13, outline:"none", boxSizing:"border-box", cursor:"pointer", appearance:"none", WebkitAppearance:"none" }}
                >
                  <option value="">Select POS code...</option>
                  {Object.entries(PLACE_OF_SERVICE).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
                {placeOfService && (
                  <span
                    onClick={() => setPlaceOfService("")}
                    style={{ flexShrink:0, fontSize:11, fontWeight:700, color:"#3a5a7a", cursor:"pointer", padding:"4px 8px", borderRadius:6, border:`1px solid ${BORDER}`, background:"#0a1525" }}
                  >✕ Clear</span>
                )}
              </div>
              {placeOfService && (
                <div style={{ marginTop:6, padding:"7px 11px", borderRadius:7, background:"rgba(56,189,248,0.07)", border:"1.5px solid rgba(56,189,248,0.2)", fontSize:12, color:"#38bdf8", fontWeight:600 }}>
                  📍 POS {placeOfService} — {PLACE_OF_SERVICE[placeOfService]}
                </div>
              )}
            </div>

            {askDate && (
              <div style={{ marginBottom:14 }}>
                <label htmlFor="dos" style={{ display:"block", fontSize:12.5, fontWeight:700, color:"#7dd3fc", marginBottom:6 }}>Date of service <span style={{ fontWeight:400, color:"#94a3b8" }}>(bundling rules change every quarter)</span></label>
                <input id="dos" type="date" value={dateOfService} onChange={e => setDateOfService(e.target.value)}
                  style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:`2px solid ${dateOfService ? "#38bdf8" : BORDER}`, background:"#0a1525", color:"#e2e8f0", fontSize:13, outline:"none", boxSizing:"border-box", colorScheme:"dark" }} />
                <p style={{ margin:"6px 0 0", fontSize:12, color:"#94a3b8", lineHeight:1.5 }}>Also add every other code billed that day under Billed CPTs.</p>
              </div>
            )}

            {/* ── STEP 7: ADDITIONAL CONTEXT ── */}
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:6, display:"flex", alignItems:"center", gap:7 }}>
                <span style={{ background:"#1a2d47", color:"#3a5a7a", borderRadius:"50%", width:17, height:17, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800 }}>7</span>
                Additional Context
                <span style={{ fontWeight:400, color:"#2a4a6a", textTransform:"none", fontSize:11 }}>(optional)</span>
              </div>
              <textarea value={additionalContext} onChange={e => setAdditionalContext(e.target.value)} rows={2}
                placeholder="e.g. Auth was obtained, payer is Medicare, modifier -25 was on claim..."
                style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:`2px solid ${BORDER}`, background:"#0a1525", color:"#8a9baa", fontSize:12, outline:"none", resize:"vertical", boxSizing:"border-box", lineHeight:1.5 }} />
            </div>

            <div style={{ display:"flex", gap:9 }}>
              <button onClick={runAnalysis} disabled={loading}
                style={{ flex:1, padding:"12px", borderRadius:10, border:"none", background:loading?"#0f1929":`linear-gradient(135deg,${ACCENT},#0284c7)`, color:loading?"#3a5a7a":"#03111f", fontSize:14, fontWeight:800, cursor:loading?"not-allowed":"pointer", boxShadow:loading?"none":"0 4px 18px rgba(56,189,248,0.2)" }}>
                {loading ? "🔍  Analyzing..." : "⚡  Analyze — True or False Denial?"}
              </button>
              {(billedLines.length>0||deniedLines.length>0||denialCode||result) && (
                <button onClick={reset} style={{ padding:"12px 15px", borderRadius:10, border:`1.5px solid ${BORDER}`, background:"transparent", color:"#3a5a7a", fontSize:12, fontWeight:600, cursor:"pointer" }}>Reset</button>
              )}
            </div>
          </div>

          {/* ── LOADING STATE — context-aware with stage cycling ── */}
          {loading && (() => {
            const carc    = carcNumber(denialCode);
            const lineDx  = deniedLines.map(l => l.dx).filter(Boolean).join(", ");
            const dxCodes = [lineDx, icd10Codes.trim()].filter(Boolean).join(", ");
            const isCov   = CARC_GROUPS.coverage.includes(carc) && !!payerName && !!dxCodes;
            const isMN    = CARC_GROUPS.medNec.includes(carc) && !!dxCodes;
            const isNC    = CARC_GROUPS.ncci.includes(carc);
            const isAU    = CARC_GROUPS.auth.includes(carc) && !!payerName;
            const isCM    = CARC_GROUPS.modifier.includes(carc) || MODIFIER_RARCS.includes((rarcCode||"").trim().toUpperCase());
            const isGrounded = isCov || isMN || isNC || isAU || isCM;
            const deniedCpts = deniedLines.map(l => l.cpt).join(", ");

            const configs = {
              cov: {
                icon: "📋",
                stages: [
                  `Searching ${payerName} clinical policy for CPT ${deniedCpts}…`,
                  `Checking covered indications & CPB criteria…`,
                  `Assessing dispute strength & appeal options…`,
                ],
                sub: "Coverage policy · CPB criteria · Appeal assessment",
              },
              mn: {
                icon: "🏥",
                stages: [
                  `Looking up active LCD/NCD for CPT ${deniedCpts}…`,
                  `Matching ICD-10 ${dxCodes} to coverage criteria…`,
                  `Assessing medical necessity & documentation gaps…`,
                ],
                sub: "CMS coverage database · LCD/NCD · Necessity criteria",
              },
              ncci: {
                icon: "🔗",
                stages: [
                  `Verifying NCCI edit tables for CPT pair…`,
                  `Checking Column 1 / Column 2 relationship…`,
                  `Reviewing modifier exceptions & appeal options…`,
                ],
                sub: "NCCI PTP edits · Column logic · Modifier check",
              },
              auth: {
                icon: "🔐",
                stages: [
                  `Searching ${payerName} authorization requirements…`,
                  `Checking POS-specific auth rules for CPT ${deniedCpts}…`,
                  `Evaluating retroactive auth & dispute options…`,
                ],
                sub: "Payer auth policy · POS rules · Dispute options",
              },
              cm: {
                icon: "🏷️",
                stages: [
                  `Isolating the modifier on CPT ${deniedCpts}…`,
                  `Checking NCCI modifier indicator & MPFS flags…`,
                  `Assessing fix-and-resubmit vs appeal…`,
                ],
                sub: "Modifier validity · NCCI/MPFS indicators · Resubmit vs appeal",
              },
              default: {
                icon: "🔬",
                stages: [
                  `Reviewing ${denialCode} rules & claim details…`,
                  `Evaluating CPT codes & denial criteria…`,
                  `Assessing corrective actions & appeal options…`,
                ],
                sub: "Denial rules · CPT evaluation · Appeal options",
              },
            };

            const cfg = isCov ? configs.cov : isMN ? configs.mn : isNC ? configs.ncci : isAU ? configs.auth : isCM ? configs.cm : configs.default;

            return (
              <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:16, padding:"28px 20px", textAlign:"center" }}>
                <div style={{ fontSize:28, marginBottom:10 }}>{cfg.icon}</div>
                <div style={{ fontSize:14, color:"#7a9bbf", fontWeight:600, marginBottom:5, minHeight:22 }}>
                  {cfg.stages[loadingStage]}
                </div>
                <div style={{ fontSize:12, color:"#2a4a6a", marginBottom: isGrounded ? 10 : 0 }}>
                  {cfg.sub}
                </div>
                {isGrounded && (
                  <div style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:11, fontWeight:700, color:ACCENT, background:"rgba(56,189,248,0.07)", border:`1px solid rgba(56,189,248,0.2)`, borderRadius:6, padding:"4px 11px" }}>
                    <span style={{ width:6, height:6, borderRadius:"50%", background:ACCENT, display:"inline-block", animation:"pulse2 1.2s infinite" }}/>
                    Live web search active — may take 10–15 seconds
                  </div>
                )}
                <div style={{ display:"flex", justifyContent:"center", gap:7, marginTop:14 }}>
                  {[0, 0.2, 0.4].map((d, i) => (
                    <div key={i} style={{ width:8, height:8, borderRadius:"50%", background:ACCENT, animation:`pulse2 1.2s ${d}s infinite` }}/>
                  ))}
                </div>
              </div>
            );
          })()}

          {result && !loading && ai && (
            <div ref={resultRef}>
              <div style={{ background:CARD, border:`1.5px solid ${vc}35`, borderRadius:16, padding:"18px 20px", marginBottom:11, position:"relative", overflow:"hidden" }}>
                <div style={{ position:"absolute", top:0, left:0, right:0, height:3, background:`linear-gradient(90deg,${vc},transparent)` }}/>
                <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                  <span style={{ fontSize:36 }}>{vi}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.09em", marginBottom:3 }}>
                      Denial Analysis — {result.denialCode}{result.rarcCode ? ` + ${result.rarcCode}` : ""}
                    </div>
                    <div style={{ fontSize:22, fontWeight:800, color:vc, marginBottom:3 }}>{vl}</div>
                    {ai.verdictSummary && <p style={{ margin:0, fontSize:13, color:"#7a9bbf", lineHeight:1.6 }}>{ai.verdictSummary}</p>}
                    <div style={{ marginTop:8 }}>
                      {bundlingLeads
                        ? <span style={{ fontSize:10, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:4, padding:"2px 8px" }}>🏛️ Checked against CMS data</span>
                        : (ai.coverageCheck?.matches || []).some(m => m.match_quality === "GROUP")
                        ? <span style={{ fontSize:10, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:4, padding:"2px 8px" }}>🏛️ CMS Coverage Data — Group-Confirmed</span>
                        : ai.wasGrounded
                          ? <span style={{ fontSize:10, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:4, padding:"2px 8px" }}>{aiLeads ? "🌐 AI verdict, based on the sources below" : "🌐 Web-Grounded — Live CMS/Payer Data"}</span>
                          : <span style={{ fontSize:10, fontWeight:700, color:"#64748b", background:"rgba(100,116,139,0.1)", border:"1px solid rgba(100,116,139,0.25)", borderRadius:4, padding:"2px 8px" }}>🧠 AI Knowledge Only — Verify with CMS</span>
                      }
                    </div>
                  </div>
                  {!["NOTES", "SURGERY", "PAYER"].includes(ai.bundlingHeadline) && <div style={{ textAlign:"center", flexShrink:0 }}>
                    <div style={{ fontSize:10, color:"#3a5a7a", fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:5 }}>Confidence</div>
                    <div style={{ position:"relative", width:64, height:64 }}>
                      <svg width="64" height="64" viewBox="0 0 64 64">
                        <circle cx="32" cy="32" r="26" fill="none" stroke={BORDER} strokeWidth="6"/>
                        <circle cx="32" cy="32" r="26" fill="none" stroke={vc} strokeWidth="6"
                          strokeDasharray={`${2*Math.PI*26}`}
                          strokeDashoffset={`${2*Math.PI*26*(1-(ai.confidence ?? 0)/100)}`}
                          strokeLinecap="round" transform="rotate(-90 32 32)"/>
                      </svg>
                      <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800, color:vc, fontFamily:"monospace" }}>
                        {ai.confidence ?? 0}%
                      </div>
                    </div>
                  </div>}
                </div>
              </div>

              <div style={{ background:CARD, border:`1px solid ${BORDER}`, borderRadius:16, padding:"18px 20px" }}>
                {!cmsLeads && ai.denialRuleExplained && (
                  <div style={{ background:"rgba(56,189,248,0.06)", border:"1.5px solid rgba(56,189,248,0.2)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:ACCENT, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:7 }}>📖 What {result.denialCode} Means</div>
                    <p style={{ margin:0, fontSize:13, color:"#a0bcce", lineHeight:1.7 }}>{ai.denialRuleExplained}</p>
                  </div>
                )}

                {/* ── Custom denial-code definition (AI-resolved when the code isn't in the dictionary) ── */}
                {ai.denialCodeDefinition && !result.codeInfo && (
                  <div style={{ background:`${ACCENT}0d`, border:`1.5px solid ${ACCENT}40`, borderRadius:11, padding:"12px 15px", marginBottom:11 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                      <span style={{ fontSize:14 }}>✨</span>
                      <span style={{ fontSize:11, fontWeight:700, color:ACCENT, textTransform:"uppercase", letterSpacing:"0.08em" }}>{result.denialCode} — Code Meaning (custom)</span>
                    </div>
                    <p style={{ margin:0, fontSize:12, color:"#7a9bbf", lineHeight:1.7 }}>{ai.denialCodeDefinition}</p>
                  </div>
                )}

                {/* ── RARC definition (AI-resolved for any remark code, dictionary or not) ── */}
                {ai.rarcDefinition && result.rarcCode && (
                  <div style={{ background:"rgba(139,92,246,0.06)", border:"1.5px solid rgba(139,92,246,0.25)", borderRadius:11, padding:"12px 15px", marginBottom:11 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                      <span style={{ fontSize:14 }}>🏷️</span>
                      <span style={{ fontSize:11, fontWeight:700, color:"#a78bfa", textTransform:"uppercase", letterSpacing:"0.08em" }}>RARC {result.rarcCode} — Remark Code Meaning</span>
                    </div>
                    <p style={{ margin:0, fontSize:12, color:"#7a9bbf", lineHeight:1.7 }}>{ai.rarcDefinition}</p>
                  </div>
                )}

                {/* ── CMS Coverage Check (authoritative LCD/NCD medical-necessity result) ── */}
                {ai.coverageCheck && !payerPolicyBox && (ai.coverageCheck.matches?.length > 0 || ai.coverageCheck.isMedicareAdvantage || ai.coverageCheck.issue) && (
                  <div style={{ background:"rgba(52,211,153,0.05)", border:"1.5px solid rgba(52,211,153,0.3)", borderRadius:11, padding:"12px 15px", marginBottom:11 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:8 }}>
                      <span style={{ fontSize:14 }}>🏛️</span>
                      <span style={{ fontSize:11, fontWeight:700, color:"#34d399", textTransform:"uppercase", letterSpacing:"0.08em" }}>
                        CMS Coverage Check{ai.coverageCheck.state ? ` — ${ai.coverageCheck.state}` : ""}
                      </span>
                    </div>
                    {ai.coverageCheck.isMedicareAdvantage && (
                      <p style={{ margin:"0 0 8px", fontSize:11, color:"#f59e0b", lineHeight:1.6 }}>
                        ⚠️ Medicare Advantage plan — any LCD/NCD shown is a strong reference, not a binding rule (MA plans may set their own policy).
                      </p>
                    )}
                    {ai.coverageCheck.issue && (
                      <p style={{ margin:"0 0 8px", fontSize:12, color:"#f59e0b", lineHeight:1.6 }}>
                        {{
                          NO_PAYER:       "CMS lookup not run: no payer entered. Type the payer with its state, e.g. Medicare of Georgia.",
                          NOT_MEDICARE:   "CMS lookup not run: this payer isn't recognized as Medicare, and LCDs/NCDs don't bind other payers. If it is a Medicare plan, include the word Medicare and the state.",
                          NO_STATE:       "CMS lookup not run: no state found in the payer name. LCDs vary by state, so type e.g. Medicare of Georgia.",
                          NO_CPT:         "CMS lookup not run: no valid CPT/HCPCS code found on the denied line.",
                          NOT_CONFIGURED: "CMS lookup not run: the Supabase URL or key is missing from this deployment's environment variables.",
                          LOOKUP_FAILED:  "CMS lookup failed: the coverage database returned an error. Check the server logs for coverage_lookup.",
                          ONLY_OTHER_MAC: `CMS lookup ran, but found no policy from this state's MAC (${ai.coverageCheck.stateMac}) for these codes. This does not mean the service is covered or non-covered.`,
                          NO_MATCH:       `CMS lookup ran, but found no policy data for CPT ${ai.coverageCheck.cpt}${ai.coverageCheck.icd10 ? ` with ICD-10 ${ai.coverageCheck.icd10}` : ""} in ${ai.coverageCheck.state}. This does not mean the service is covered or non-covered.`,
                        }[ai.coverageCheck.issue]}
                      </p>
                    )}
                    {[...new Set((ai.coverageCheck.matches || []).map(m => m.cpt))].map(cpt => {
                      const forCpt = ai.coverageCheck.matches.filter(m => m.cpt === cpt);
                      const good = [...new Set(forCpt.filter(m => m.icd_status === "COVERED" && m.match_quality === "GROUP").map(m => m.icd10))];
                      return (
                        <p key={cpt} style={{ margin:"0 0 8px", fontSize:12.5, fontWeight:700, lineHeight:1.6, color: good.length ? "#34d399" : "#f59e0b" }}>
                          {good.length
                            ? `CPT ${cpt}: supported by ${good.join(", ")}. Confirm it was linked to this line on the claim.`
                            : `CPT ${cpt}: no entered diagnosis is confirmed as covered.`}
                        </p>
                      );
                    })}
                    {[["unmatched","No policy data found for"],["failed","Lookup failed for"],["skipped","Too many codes, not checked"]].map(([k, label]) =>
                      !ai.coverageCheck.issue && ai.coverageCheck[k]?.length > 0 && (
                        <p key={k} style={{ margin:"0 0 8px", fontSize:11.5, color:"#94a3b8", lineHeight:1.6 }}>
                          {label}: {ai.coverageCheck[k].map(p => p.icd10 ? `${p.cpt} + ${p.icd10}` : p.cpt).join("; ")}
                        </p>
                      ))}
                    <details open={ai.coverageCheck.matches?.length > 0 ? undefined : true}>
                    {ai.coverageCheck.matches?.length > 0 && <summary style={{ fontSize:12.5, color:"#94a3b8", cursor:"pointer", marginBottom:8 }}>Policy details: {[...new Set(ai.coverageCheck.matches.map(m => m.contractor ? `${m.display_id} (${m.contractor})` : m.display_id))].join(", ")}</summary>}
                    {[...(ai.coverageCheck.matches || [])].sort((x, y) => (y.icd_status === "COVERED") - (x.icd_status === "COVERED")).map((m, i, arr) => {
                      const q = m.match_quality;
                      const dx = m.icd10 ? `ICD-10 ${m.icd10}` : "No diagnosis entered, so coverage";
                      let st;
                      if (m.icd_status === "COVERED")         st = { c:"#34d399", label:"COVERED",         t:`${dx} supports medical necessity for CPT ${m.cpt}` };
                      else if (m.icd_status === "NONCOVERED") st = { c:"#f87171", label:"NON-COVERED",     t:`${dx} does NOT support medical necessity for CPT ${m.cpt}` };
                      else if (q === "DIFFERENT_GROUP")       st = { c:"#f59e0b", label:"DIFFERENT GROUP", t:`${dx} appears in this article but under a different procedure group — it does not establish coverage for CPT ${m.cpt}` };
                      else                                    st = { c:"#94a3b8", label:"NOT LINKED",      t:`${dx} is not linked to CPT ${m.cpt} in this policy` };
                      const qNote = q === "GROUP" ? "Confirmed in the same coverage group" : q === "DIFFERENT_GROUP" ? "Listed under a different procedure group" : !["COVERED", "NONCOVERED"].includes(m.icd_status) ? (m.icd10 ? "This diagnosis is not listed in the article" : "Enter an ICD-10 code to check coverage") : "Co-listed only — group structure unavailable, verify";
                      return (
                        <div key={i} style={{ marginBottom:8, paddingBottom:8, borderBottom: i < arr.length-1 ? "1px solid rgba(148,163,184,0.12)" : "none" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:7, flexWrap:"wrap", marginBottom:3 }}>
                            <span style={{ fontSize:10, fontWeight:700, color:st.c, background:`${st.c}18`, border:`1px solid ${st.c}55`, borderRadius:4, padding:"2px 7px" }}>{st.label}</span>
                            {q === "GROUP" && <span style={{ fontSize:9, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.12)", border:"1px solid rgba(52,211,153,0.4)", borderRadius:4, padding:"2px 6px" }}>GROUP-CONFIRMED</span>}
                            {m.url
                              ? <a href={m.url} target="_blank" rel="noreferrer" style={{ fontSize:12, color:"#7dd3fc", fontWeight:600, textDecoration:"none" }}>{m.doc_type} {m.display_id} ↗</a>
                              : <span style={{ fontSize:12, color:"#c8d8ea", fontWeight:600 }}>{m.doc_type} {m.display_id}</span>}
                          </div>
                          <p style={{ margin:0, fontSize:11.5, color:"#7a9bbf", lineHeight:1.6 }}>{m.title}</p>
                          <p style={{ margin:"2px 0 0", fontSize:11, color:"#94a3b8", lineHeight:1.6 }}>Contractor: {m.contractor || "unknown — check it matches the MAC on the remittance"}</p>
                          <p style={{ margin:"4px 0 0", fontSize:11.5, color:st.c, lineHeight:1.6 }}>{st.t}</p>
                          <p style={{ margin:"3px 0 0", fontSize:10, color:"#5a7a9a", fontStyle:"italic" }}>{qNote}</p>
                        </div>
                      );
                    })}
                    {ai.coverageCheck.otherContractors?.length > 0 && (
                      <p style={{ margin:"0 0 8px", fontSize:11.5, color:"#f59e0b", lineHeight:1.6 }}>
                        Not used, from a different MAC (don't cite): {ai.coverageCheck.otherContractors.map(o => `${o.display_id} (${o.contractor})`).join("; ")}
                      </p>
                    )}
                    </details>
                    {(ai.coverageCheck.matches?.length > 0 || ["NO_MATCH", "ONLY_OTHER_MAC"].includes(ai.coverageCheck.issue)) && (() => {
                      const sync = ai.coverageCheck.sync;
                      const stale = !sync || sync.ageDays > 14;
                      const when = sync ? new Date(sync.lastSyncAt).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" }) : null;
                      return (
                        <p style={{ margin:"2px 0 0", fontSize: stale ? 11.5 : 10, color: stale ? "#f59e0b" : "#5a7a9a", lineHeight:1.5 }}>
                          {stale
                            ? `⚠️ ${sync ? `CMS data last synced ${when} (${sync.ageDays} days ago)` : "CMS sync date unknown"}. Policies may have changed: confirm on the CMS page before acting.`
                            : `Source: CMS Medicare Coverage Database, synced ${when}. Verify against current CMS coverage.`}
                        </p>
                      );
                    })()}
                  </div>
                )}

                {screening && <ScreeningCard screening={screening} />}

                {ai.bundlingCheck && <BundlingCard key={JSON.stringify([ai.bundlingCheck, result.claim])} check={ai.bundlingCheck} payerName={result.payerName} followUp={ai.followUp} onSurgery={checkSurgery} />}

                {aiLeads && sourcesCard}

                {/* ── Commercial payer policy check (medical necessity, payer isn't Medicare) ── */}
                {payerPolicyBox && (
                  <PayerPolicyCheck key={`${result.payerName}|${ai.coverageCheck.cpt}|${ai.coverageCheck.icd10}`} payerName={result.payerName}
                    cpts={ai.coverageCheck.cpt.split(", ")} icds={ai.coverageCheck.icd10 ? ai.coverageCheck.icd10.split(", ") : []} />
                )}

                {/* ── Documentation checklist, one per policy from the state's MAC ── */}
                {[...new Set((ai.coverageCheck?.matches || []).map(m => m.display_id))].slice(0, 3).map(id => {
                  const rows = ai.coverageCheck.matches.filter(m => m.display_id === id);
                  const uniq = list => [...new Set(list.filter(Boolean))];
                  const cpts = uniq(rows.map(m => m.cpt)), icds = uniq(rows.map(m => m.icd10));
                  const covered = uniq(rows.filter(m => m.icd_status === "COVERED" && m.match_quality === "GROUP").map(m => m.icd10));
                  if (screening?.service === "COLONOSCOPY" && cpts.every(c => screening.lines.some(l => l.cpt === c))) return null; // screening rules apply instead
                  return <DocChecklist key={`${id}|${cpts}|${icds}`} articleId={id} cpts={cpts} icds={icds} coveredDx={covered} />;
                })}

                <Fold on={cmsLeads || bundlingLeads} note={bundlingLeads ? "not from CMS" : undefined}>
                {cmsLeads && ai.denialRuleExplained && (
                  <div style={{ background:"rgba(56,189,248,0.06)", border:"1.5px solid rgba(56,189,248,0.2)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:ACCENT, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:7 }}>📖 What {result.denialCode} Means</div>
                    <p style={{ margin:0, fontSize:13, color:"#a0bcce", lineHeight:1.7 }}>{ai.denialRuleExplained}</p>
                  </div>
                )}

                {/* ── NCCI Edit Currency (which quarterly cycle the cited source reflects) ── */}
                {ai.ncciCurrency && (() => {
                  const c = ai.ncciCurrency;
                  const cfg = {
                    current:  { color:"#34d399", bg:"rgba(52,211,153,0.06)",  bd:"rgba(52,211,153,0.3)",  icon:"✓",  title:"Source reflects the current NCCI cycle",
                                text:`The NCCI source the AI cited is on the ${c.sourceLabel || c.currentLabel} cycle — current as of today (${c.currentLabel}, ${c.currentWindow}).` },
                    outdated: { color:"#f59e0b", bg:"rgba(245,158,11,0.06)", bd:"rgba(245,158,11,0.3)", icon:"⚠️", title:"Source may reference an older NCCI cycle",
                                text:`The cited source appears to reference ${c.sourceLabel}. The current cycle is ${c.currentLabel} (${c.currentWindow}). Re-verify this CPT pair against the current NCCI edit file before acting.` },
                    ahead:    { color:"#38bdf8", bg:"rgba(56,189,248,0.06)", bd:"rgba(56,189,248,0.3)", icon:"ℹ️", title:"Source references a later NCCI cycle",
                                text:`The cited source references ${c.sourceLabel}, ahead of the current ${c.currentLabel} cycle (${c.currentWindow}). Confirm the effective date applies to your date of service.` },
                    unknown:  { color:"#94a3b8", bg:"rgba(148,163,184,0.06)", bd:"rgba(148,163,184,0.25)", icon:"❔", title:"NCCI cycle not stated on the cited source",
                                text:`The cited source did not state which NCCI cycle it reflects. The current cycle is ${c.currentLabel} (${c.currentWindow}) — verify this CPT pair against the current NCCI edit file.` },
                  }[c.status];
                  if (!cfg) return null;
                  return (
                    <div style={{ background:cfg.bg, border:`1.5px solid ${cfg.bd}`, borderRadius:11, padding:"12px 15px", marginBottom:11 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                        <span style={{ fontSize:14 }}>{cfg.icon}</span>
                        <span style={{ fontSize:11, fontWeight:700, color:cfg.color, textTransform:"uppercase", letterSpacing:"0.08em" }}>NCCI Edit Currency — {cfg.title}</span>
                      </div>
                      <p style={{ margin:0, fontSize:12, color:"#7a9bbf", lineHeight:1.7 }}>{cfg.text}</p>
                      <div style={{ marginTop:8, display:"flex", gap:8, flexWrap:"wrap" }}>
                        <span style={{ fontSize:10, fontWeight:700, color:cfg.color, background:cfg.bg, border:`1px solid ${cfg.bd}`, borderRadius:4, padding:"2px 8px" }}>Current cycle: {c.currentLabel}</span>
                        {c.sourceLabel && <span style={{ fontSize:10, fontWeight:700, color:"#7a9bbf", background:"rgba(148,163,184,0.08)", border:"1px solid rgba(148,163,184,0.25)", borderRadius:4, padding:"2px 8px" }}>Source cycle: {c.sourceLabel}</span>}
                      </div>
                    </div>
                  );
                })()}

                {/* ── LCD / NCD Reference Card ── */}
                {ai.lcdNcdReference?.type && ai.lcdNcdReference.type !== "NONE" && (
                  <div style={{ background:"rgba(220,38,38,0.05)", border:"1.5px solid rgba(220,38,38,0.3)", borderRadius:11, padding:"14px 15px", marginBottom:11 }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:9 }}>
                      <div style={{ fontSize:11, fontWeight:700, color:"#f87171", textTransform:"uppercase", letterSpacing:"0.08em" }}>
                        🏥 Governing {ai.lcdNcdReference.type} Policy
                      </div>
                      {ai.lcdVerification?.status === "VERIFIED"
                        ? <span style={{ fontSize:10, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:4, padding:"2px 7px" }}>✓ Active in CMS data</span>
                        : ai.lcdVerification?.status === "INACTIVE"
                          ? <span style={{ fontSize:10, fontWeight:700, color:"#f87171", background:"rgba(248,113,113,0.12)", border:"1px solid rgba(248,113,113,0.45)", borderRadius:4, padding:"2px 7px" }}>⛔ Not active — {ai.lcdVerification.docStatus}</span>
                        : ai.lcdVerification?.status === "STATUS_UNKNOWN"
                          ? <span style={{ fontSize:10, fontWeight:700, color:"#f59e0b", background:"rgba(245,158,11,0.1)", border:"1px solid rgba(245,158,11,0.3)", borderRadius:4, padding:"2px 7px" }}>⚠️ In CMS data — status unconfirmed</span>
                        : ai.lcdVerification?.status === "NOT_FOUND"
                          ? <span style={{ fontSize:10, fontWeight:700, color:"#f87171", background:"rgba(248,113,113,0.12)", border:"1px solid rgba(248,113,113,0.45)", borderRadius:4, padding:"2px 7px" }}>⚠️ Not found in CMS data — unverified</span>
                          : ai.wasGrounded
                            ? <span style={{ fontSize:10, fontWeight:700, color:"#34d399", background:"rgba(52,211,153,0.1)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:4, padding:"2px 7px" }}>🌐 Found via Live Search</span>
                            : <span style={{ fontSize:10, fontWeight:700, color:"#f59e0b", background:"rgba(245,158,11,0.1)", border:"1px solid rgba(245,158,11,0.3)", borderRadius:4, padding:"2px 7px" }}>⚠️ Verify Article Number</span>
                      }
                    </div>
                    {ai.lcdNcdReference.articleNumber && (
                      <div style={{ fontSize:15, fontWeight:800, color:"#e2e8f0", marginBottom:3, fontFamily:"monospace", letterSpacing:"0.04em" }}>
                        {ai.lcdNcdReference.articleNumber}
                      </div>
                    )}
                    {ai.lcdVerification?.status === "INACTIVE" && (
                      <p style={{ margin:"0 0 8px", fontSize:11.5, color:"#f87171", lineHeight:1.6, fontWeight:600 }}>
                        ⛔ This policy is listed as "{ai.lcdVerification.docStatus}" in the CMS data. Do not cite it as current policy. Find the version in effect on the date of service.
                      </p>
                    )}
                    {ai.lcdVerification?.status === "NOT_FOUND" && (
                      <p style={{ margin:"0 0 8px", fontSize:11.5, color:"#f87171", lineHeight:1.6, fontWeight:600 }}>
                        ⚠️ This article number was not found in the CMS coverage database — it may be inaccurate or fabricated by the AI. Do not cite it in an appeal without confirming it directly on CMS.
                      </p>
                    )}
                    {ai.lcdNcdReference.title && (
                      <div style={{ fontSize:13, fontWeight:600, color:"#a0bcce", marginBottom:8 }}>
                        {ai.lcdNcdReference.title}
                      </div>
                    )}
                    {ai.lcdNcdReference.summary && (
                      <p style={{ margin:"0 0 10px", fontSize:12, color:"#7a9bbf", lineHeight:1.7 }}>
                        {ai.lcdNcdReference.summary}
                      </p>
                    )}
                    <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                      {ai.lcdNcdReference.url ? (
                        <a href={ai.lcdNcdReference.url} target="_blank" rel="noopener noreferrer"
                          style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:12, fontWeight:700, color:"#f87171", textDecoration:"none", background:"rgba(220,38,38,0.1)", border:"1px solid rgba(220,38,38,0.35)", borderRadius:6, padding:"6px 11px" }}>
                          📋 View {ai.lcdNcdReference.articleNumber || ai.lcdNcdReference.type} on CMS →
                        </a>
                      ) : (
                        <a href="https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active" target="_blank" rel="noopener noreferrer"
                          style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:12, fontWeight:700, color:"#f87171", textDecoration:"none", background:"rgba(220,38,38,0.1)", border:"1px solid rgba(220,38,38,0.35)", borderRadius:6, padding:"6px 11px" }}>
                          🔍 Search CMS Coverage Database →
                        </a>
                      )}
                      <a href="https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active" target="_blank" rel="noopener noreferrer"
                        style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:12, fontWeight:600, color:"#64748b", textDecoration:"none", background:"rgba(100,116,139,0.08)", border:"1px solid rgba(100,116,139,0.25)", borderRadius:6, padding:"6px 11px" }}>
                        🗂️ Browse Active LCDs/NCDs
                      </a>
                    </div>
                  </div>
                )}

                {isTrue  && <Section icon="❌" title="Why This Denial Is Valid"          color="#ef4444" items={ai.whyTrueDenial} />}
                {isFalse && <Section icon="✅" title="Why This Denial Is Incorrect"      color="#22c55e" items={ai.whyFalseDenial} />}
                {isFalse && ai.whyTrueDenial?.length>0  && <Section icon="⚠️" title="What Payer May Cite"        color="#f59e0b" items={ai.whyTrueDenial} />}
                {isTrue  && ai.whyFalseDenial?.length>0 && <Section icon="💡" title="Potentially Disputable"     color="#a78bfa" items={ai.whyFalseDenial} />}
                {isUncertain && ai.whyTrueDenial?.length>0  && <Section icon="⚖️" title="Factors Supporting the Denial"   color="#f59e0b" items={ai.whyTrueDenial} note="Cannot confirm without payer-specific contract terms or clinical documentation." />}
                {isUncertain && ai.whyFalseDenial?.length>0 && <Section icon="💡" title="Factors Supporting a Dispute"    color="#94a3b8" items={ai.whyFalseDenial} note="Review against your provider agreement and the actual remittance before acting." />}
                {isUncertain && (
                  <div style={{ background:"rgba(148,163,184,0.06)", border:"1.5px solid rgba(148,163,184,0.25)", borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:7 }}>❓ Why This Cannot Be Determined</div>
                    <p style={{ margin:0, fontSize:13, color:"#7a9bbf", lineHeight:1.7 }}>{ai.verdictSummary}</p>
                  </div>
                )}
                {ai.billingErrors?.length>0    && <Section icon="🔴" title="Billing Errors Identified"           color="#f87171" items={ai.billingErrors} note="These are the likely root cause of the denial." />}
                {(() => {
                  const raw = Array.isArray(ai.modifierGuidance) ? ai.modifierGuidance : [ai.modifierGuidance];
                  const items = raw.filter(x => x && typeof x === "string" && !["null","none","n/a","na"].includes(x.trim().toLowerCase()));
                  return items.length > 0 ? <Section icon="🏷️" title="Modifier Analysis" color="#c084fc" items={items} /> : null;
                })()}
                {ai.correctiveActions?.length>0 && <Section icon="🔧" title={isUncertain ? "What to Do Next" : "How to Correct & Resubmit"} color={ACCENT} items={ai.correctiveActions} />}
                {isFalse && ai.appealSteps?.length>0        && <Section icon="⚖️" title="Steps to Appeal & Get Paid" color="#22c55e"  items={ai.appealSteps} />}
                {(isTrue || isUncertain) && ai.appealSteps?.length>0        && <Section icon="⚖️" title="Appeal Steps (if disputing)" color="#a78bfa" items={ai.appealSteps} />}

                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:11, marginBottom:11 }}>
                  {!cmsLeads && ai.documentationNeeded?.length>0 && (
                    <div style={{ background:"rgba(255,255,255,0.02)", border:`1.5px solid ${BORDER}`, borderRadius:11, padding:"13px 15px" }}>
                      <div style={{ fontSize:11, fontWeight:700, color:"#3a5a7a", textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:9 }}>📁 Documentation Needed</div>
                      {ai.documentationNeeded.map((d,i) => (
                        <div key={i} style={{ display:"flex", gap:7, alignItems:"flex-start", marginBottom:5 }}>
                          <span style={{ color:"#3a5a7a", fontWeight:800, fontSize:12, flexShrink:0 }}>›</span>
                          <span style={{ fontSize:12, color:"#7a9bbf", lineHeight:1.5 }}>{d}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display:"flex", flexDirection:"column", gap:11 }}>
                    {ai.timingAdvice && (
                      <div style={{ background:"rgba(245,158,11,0.06)", border:"1.5px solid rgba(245,158,11,0.25)", borderRadius:11, padding:"13px 15px", flex:1 }}>
                        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:7 }}>
                          <div style={{ fontSize:11, fontWeight:700, color:"#f59e0b", textTransform:"uppercase", letterSpacing:"0.07em" }}>⏰ Timing / Deadline</div>
                          <span style={{ fontSize:10, fontWeight:700, color:"#f59e0b", background:"rgba(245,158,11,0.15)", border:"1px solid rgba(245,158,11,0.35)", borderRadius:4, padding:"2px 7px" }}>⚠️ Verify with payer</span>
                        </div>
                        <p style={{ margin:0, fontSize:12, color:"#a0bcce", lineHeight:1.6 }}>{ai.timingAdvice}</p>
                      </div>
                    )}
                    {ai.escalationPath && (
                      <div style={{ background:"rgba(167,139,250,0.06)", border:"1.5px solid rgba(167,139,250,0.25)", borderRadius:11, padding:"13px 15px", flex:1 }}>
                        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:7 }}>
                          <div style={{ fontSize:11, fontWeight:700, color:"#c084fc", textTransform:"uppercase", letterSpacing:"0.07em" }}>🔺 Escalation Path</div>
                          <span style={{ fontSize:10, fontWeight:700, color:"#c084fc", background:"rgba(167,139,250,0.15)", border:"1px solid rgba(167,139,250,0.35)", borderRadius:4, padding:"2px 7px" }}>⚠️ Verify with payer</span>
                        </div>
                        <p style={{ margin:0, fontSize:12, color:"#a0bcce", lineHeight:1.6 }}>{ai.escalationPath}</p>
                      </div>
                    )}
                  </div>
                </div>

                {ai.preventionTips?.length>0 && <Section icon="🛡️" title="Prevention Tips" color="#34d399" items={ai.preventionTips} />}

                {!aiLeads && sourcesCard}

                </Fold>

                {/* ── CMS Reference Links ── */}
                <div style={{ background:"rgba(56,189,248,0.04)", border:`1.5px solid rgba(56,189,248,0.15)`, borderRadius:11, padding:"13px 15px", marginBottom:11 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:ACCENT, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:10 }}>🔗 Verify Against Official Sources</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                    {([...CARC_GROUPS.ncci, ...CARC_GROUPS.modifier].includes(carcNumber(result.denialCode)) || result.codeInfo?.category === "NCCI Bundling" || MODIFIER_RARCS.includes(result.rarcCode)) && (
                      <a href="https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits" target="_blank" rel="noopener noreferrer"
                        style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(249,115,22,0.08)", border:"1px solid rgba(249,115,22,0.25)", textDecoration:"none" }}>
                        <span style={{ fontSize:16 }}>🔗</span>
                        <div>
                          <div style={{ fontSize:12, fontWeight:700, color:"#f97316" }}>CMS NCCI Edit Tables</div>
                          <div style={{ fontSize:11, color:"#6a7a8a" }}>Verify exact CPT code pair bundling edits</div>
                        </div>
                      </a>
                    )}
                    {(result.codeInfo?.category === "Medical Necessity") && (
                      <a href="https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active&DocType=1" target="_blank" rel="noopener noreferrer"
                        style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(220,38,38,0.08)", border:"1px solid rgba(220,38,38,0.25)", textDecoration:"none" }}>
                        <span style={{ fontSize:16 }}>🏥</span>
                        <div>
                          <div style={{ fontSize:12, fontWeight:700, color:"#f87171" }}>CMS LCD/NCD Database</div>
                          <div style={{ fontSize:11, color:"#6a7a8a" }}>Look up Local &amp; National Coverage Determinations</div>
                        </div>
                      </a>
                    )}
                    {(result.codeInfo?.category === "Coverage Denial") && (
                      <a href="https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active" target="_blank" rel="noopener noreferrer"
                        style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(220,38,38,0.08)", border:"1px solid rgba(220,38,38,0.25)", textDecoration:"none" }}>
                        <span style={{ fontSize:16 }}>📋</span>
                        <div>
                          <div style={{ fontSize:12, fontWeight:700, color:"#f87171" }}>CMS Coverage &amp; CPB Reference</div>
                          <div style={{ fontSize:11, color:"#6a7a8a" }}>Verify coverage policies and clinical criteria</div>
                        </div>
                      </a>
                    )}
                    {(result.codeInfo?.category === "Auth/Referral") && (
                      <a href="https://www.cms.gov/medicare/prior-authorization-and-pre-claim-review-initiatives" target="_blank" rel="noopener noreferrer"
                        style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(236,72,153,0.08)", border:"1px solid rgba(236,72,153,0.25)", textDecoration:"none" }}>
                        <span style={{ fontSize:16 }}>🔐</span>
                        <div>
                          <div style={{ fontSize:12, fontWeight:700, color:"#ec4899" }}>CMS Prior Authorization Guidelines</div>
                          <div style={{ fontSize:11, color:"#6a7a8a" }}>Medicare prior auth requirements by service</div>
                        </div>
                      </a>
                    )}
                    {(result.codeInfo?.category === "Timely Filing") && (
                      <a href="https://www.cms.gov/regulations-and-guidance/guidance/manuals/downloads/clm104c01.pdf" target="_blank" rel="noopener noreferrer"
                        style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(14,165,233,0.08)", border:"1px solid rgba(14,165,233,0.25)", textDecoration:"none" }}>
                        <span style={{ fontSize:16 }}>📅</span>
                        <div>
                          <div style={{ fontSize:12, fontWeight:700, color:"#0ea5e9" }}>CMS Timely Filing Guidelines</div>
                          <div style={{ fontSize:11, color:"#6a7a8a" }}>Medicare Claims Processing Manual — Chapter 1</div>
                        </div>
                      </a>
                    )}
                    <a href="https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active" target="_blank" rel="noopener noreferrer"
                      style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(99,102,241,0.08)", border:"1px solid rgba(99,102,241,0.25)", textDecoration:"none" }}>
                      <span style={{ fontSize:16 }}>📋</span>
                      <div>
                        <div style={{ fontSize:12, fontWeight:700, color:"#818cf8" }}>CMS Coverage Database</div>
                        <div style={{ fontSize:11, color:"#6a7a8a" }}>Search active LCD, NCD, and Article policies</div>
                      </div>
                    </a>
                    <a href="https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-tools" target="_blank" rel="noopener noreferrer"
                      style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 11px", borderRadius:8, background:"rgba(52,211,153,0.08)", border:"1px solid rgba(52,211,153,0.25)", textDecoration:"none" }}>
                      <span style={{ fontSize:16 }}>🛠️</span>
                      <div>
                        <div style={{ fontSize:12, fontWeight:700, color:"#34d399" }}>NCCI Tools &amp; Edit Files</div>
                        <div style={{ fontSize:11, color:"#6a7a8a" }}>Download quarterly NCCI PTP &amp; MUE tables</div>
                      </div>
                    </a>
                  </div>
                </div>

                {/* ── Disclaimer ── */}
                <div style={{ background:"rgba(245,158,11,0.05)", border:"1.5px solid rgba(245,158,11,0.2)", borderRadius:11, padding:"12px 15px", marginBottom:11 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#f59e0b", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>⚠️ Important Disclaimer</div>
                  <p style={{ margin:0, fontSize:11, color:"#6a7a8a", lineHeight:1.7 }}>
                    This analysis is AI-generated based on general CARC/RARC knowledge and billing guidelines. It is <strong style={{ color:"#a0bcce" }}>not a substitute</strong> for official CMS NCCI edit tables, LCD/NCD policies, or payer-specific contracts. Always verify bundling decisions against the current quarterly NCCI edit files and applicable MAC LCD before submitting appeals. Results may not reflect payer-specific policies or the most recent CMS quarterly updates.
                  </p>
                </div>

                <div style={{ display:"flex", gap:9, marginTop:4 }}>
                  <button onClick={reset} style={{ flex:1, padding:"10px", borderRadius:9, border:`1.5px solid ${BORDER}`, background:"transparent", color:"#3a5a7a", fontSize:13, fontWeight:600, cursor:"pointer" }}>↺ Analyze Another Denial</button>
                </div>
              </div>
            </div>
          )}

          <div style={{ textAlign:"center", marginTop:18, fontSize:11, color:"#1a2d47" }}>
            CARC · RARC · PR · OA · All Denial Codes · For revenue cycle use only · Not a legal opinion
          </div>
        </div>
      </div>
    </>
  );
}
