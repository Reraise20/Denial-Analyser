// The J.A.R.V.I.S. page's own copy of the code lists and entry rules in pages/index.js, so the classic page stays untouched.
// A code added or corrected there needs the same edit here.
export const DENIAL_CODES = {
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

export const RARC_CODES = {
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
export const CARC_GROUPS = {
  medNec:   ["50","167"],
  ncci:     ["97","59","231","236","B15"],
  auth:     ["15","197","198"],
  coverage: ["96","204","55","56"],
  modifier: ["4","182"],
};
export const MODIFIER_RARCS = ["N56","N519","M78","N822","N823"];
export const carcNumber = code => String(code || "").toUpperCase().replace(/^(CO|PR|OA|PI|CR)-/, "");

export const PLACE_OF_SERVICE = {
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

// Examples that fill in the form. Nothing runs until the biller clicks Analyze.
export const SAMPLES = [
  { id: "bundling", label: "CO-59 · Bundling", code: "CO-59", rarc: "N56", billed: ["30520", "99214-25"], denied: ["99214-25"], payer: "Medicare (Novitas)", dos: "2026-12-14", icd: "J34.2, J30.9", pos: "11" },
  { id: "surgery", label: "M144 · Global Period", code: "CO-97", rarc: "M144", billed: ["99213"], denied: ["99213"], payer: "Medicare of Texas", dos: "2026-12-14", icd: "J34.2", pos: "11" },
  { id: "necessity", label: "CO-50 · Medical Necessity", code: "CO-50", rarc: "N115", billed: ["30520"], denied: ["30520"], payer: "Medicare of Texas", dos: "", icd: "J34.2", pos: "24" },
];

// One line: CPT, then up to 4 modifiers, then a diagnosis. Hyphens, spaces and commas all work.
// Anything that isn't understood gives a message, so nothing is dropped silently.
export function parseEntry(raw) {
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
  if (dxs.length > 1) return { error: "Add one diagnosis here. Put the others in the DX box below." };
  return { cpt, modifier: modifiers.join("-"), modifiers, dx: dxs[0] || "", id: Date.now() + Math.random() };
}
export const lineLabel = l => `${l.cpt}${l.modifier ? "-" + l.modifier : ""}${l.dx ? " [" + l.dx + "]" : ""}`;
// Splits a summary into a headline (its first sentence) and the rest. A long first sentence stays in the text.
export function splitSummary(text) {
  const all = String(text || "").trim();
  const ends = [...all.matchAll(/[.!?]\s+(?=[A-Z0-9])/g)].map(m => m.index);
  const cut = ends.find(i => !/\b(vs|no|dr|e\.g|i\.e|etc|inc|u\.s)$/i.test(all.slice(0, i)));
  const first = cut === undefined ? all : all.slice(0, cut + 1);
  return first.length <= 200 ? { headline: first, rest: all.slice(first.length).trim() } : { headline: "", rest: all };
}

// Progress messages while the analysis runs. They follow the kind of denial.
export function loadingSteps({ denialCode, rarcCode, payerName, icd10Codes, deniedLines }) {
  const carc = carcNumber(denialCode), cpts = deniedLines.map(l => l.cpt).join(", ");
  const dx = [deniedLines.map(l => l.dx).filter(Boolean).join(", "), icd10Codes.trim()].filter(Boolean).join(", ");
  if (CARC_GROUPS.coverage.includes(carc) && payerName && dx) return { live: true, steps: [`Searching ${payerName} clinical policy for CPT ${cpts}…`, "Checking covered indications and policy criteria…", "Assessing dispute strength and appeal options…"] };
  if (CARC_GROUPS.medNec.includes(carc) && dx) return { live: true, steps: [`Looking up active LCD/NCD for CPT ${cpts}…`, `Matching ICD-10 ${dx} to coverage criteria…`, "Assessing medical necessity and documentation gaps…"] };
  if (CARC_GROUPS.ncci.includes(carc)) return { live: true, steps: ["Checking the CMS NCCI edits for the CPT pair…", "Checking the Column 1 / Column 2 relationship…", "Reviewing modifier exceptions and appeal options…"] };
  if (CARC_GROUPS.auth.includes(carc) && payerName) return { live: true, steps: [`Searching ${payerName} authorization requirements…`, `Checking POS-specific auth rules for CPT ${cpts}…`, "Evaluating retroactive auth and dispute options…"] };
  if (CARC_GROUPS.modifier.includes(carc) || MODIFIER_RARCS.includes(rarcCode.trim().toUpperCase())) return { live: true, steps: [`Isolating the modifier on CPT ${cpts}…`, "Checking the NCCI modifier indicator and fee schedule flags…", "Assessing fix-and-resubmit vs appeal…"] };
  return { live: false, steps: [`Reviewing ${denialCode} rules and claim details…`, "Evaluating CPT codes and denial criteria…", "Assessing corrective actions and appeal options…"] };
}
