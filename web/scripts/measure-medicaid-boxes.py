"""Measure answer boxes on BHSF Form 1-A for each spec field. Usage: measure.py form.pdf spec.json out.json"""
import json, re, sys, pdfplumber

pdf = pdfplumber.open(sys.argv[1])
spec = json.load(open(sys.argv[2]))
lines = {}
def page_lines(p):
    if p not in lines:
        lines[p] = [(l["top"], l["text"]) for l in pdf.pages[p - 1].extract_text_lines()]
    return lines[p]

END = r"^(NEED HELP|THANKS!|STEP \d|Continued on|\* An employer)"

def person_anchors(n):
    q = lambda k: k if n == 1 or k <= 4 else k + 2
    who = r"(?:you|PERSON %d)" % n
    a = {
        "listed": (r"^STEP 2: PERSON", None),
        "name": (r"^1\. First name", None), "dob": (r"^2\. Date of birth", None), "sex": (r"^2\. Date of birth", None),
        "ssn": (r"^4\. Social Security", None),
        "relationship": (r"^1\. First name", (300, 584)), "same_address": (r"^6\. Does PERSON", None),
        "ethnicity": (r"^%d\. If Hispanic" % q(5), None), "race": (r"^%d\. Race" % q(6), None),
        "files_taxes": (r"^%d\. Do" % q(7), None), "tax_joint": (r"^a\. Will .*jointly", None),
        "tax_dependents": (r"^b\. Will .*dependents", None), "tax_claimed": (r"^c\. Will .*claimed", None),
        "pregnant": (r"^%d\. " % q(8), None), "needs_coverage": (r"^%d\. " % q(9), None),
        "condition": (r"^%d\. " % q(10), None), "facility": (r"^%d\. " % q(11), None),
        "medical_bills": (r"^%d\. " % q(12), (30, 330)), "caretaker": (r"^%d\. " % q(12), (330, 584)),
        "foster_care": (r"^%d\. " % q(14), None), "lost_job_insurance": (r"^%d\. " % q(15), None),
        "student": (r"^%d\. " % q(16), None), "citizen": (r"^%d\. " % q(17), None),
        "born_us": (r"^If yes, (?:were|was) ", None), "citizen_docs": (r"^a\. Alien number", None),
        "eligible_status": (r"^If no, do", None), "immigration_docs": (r"^a\. Document type", None),
        "veteran": (r"^e\. Ha", (320, 584)),
        "job_status": (r"^Current Job", None), "employed": (r"^Current Job", None),
        "job1_employer": (r"^%d\. Employer" % q(18), None), "job1_wages": (r"^%d\. Wages" % q(20), None),
        "job1_hours": (r"^%d\. Average" % q(21), None), "job2": (r"^CURRENT JOB 2", None),
        "job2_details": (r"^%d\. Employer" % q(22), None), "job_change": (r"^%d\. In the past" % q(26), None),
        "self_employed": (r"^%d\. If self" % q(27), None), "self_employment": (r"^%d\. If self" % q(27), None),
        "other_income": (r"^%d\. OTHER" % q(28), None), "deductions": (r"^%d\. DEDUCTIONS" % q(29), None),
        "yearly_income": (r"^%d\. YEARLY" % q(30), None),
    }
    return {f"p{n}_{k}": v for k, v in a.items()}

ANCHORS = {
    "intro": (r"^Who do you need to include", None),
    "s1_name": (r"^1\. First name", None), "s1_home_address": (r"^2\. Home address", None),
    "s1_mail_different": (r"^8\. Mailing", None), "s1_mailing_address": (r"^8\. Mailing", None),
    "s1_phones": (r"^14\. Phone", None), "s1_email": (r"^16\. Do you want", None), "s1_language": (r"^17\. What", None),
    "more_people": (r"^THANKS!", None),
    "s3_aian": (r"^1\. Are you or is anyone", None), "s4_enrolled": (r"^1\. Is anyone enrolled", None),
    "s4_coverage_details": (r"^Medicaid Employer insurance", None), "s4_job_offer": (r"^2\. Is anyone listed", None),
    "s4_state_plan": (r"^Is this a state employee", None), "s5_read": (r"^STEP 5", None),
    "s5_incarcerated": (r"^Is anyone applying for coverage", None), "s5_renewal": (r"^Renewal of coverage", None),
    "s5_third_party": (r"^If anyone on this application", None), "s5_estate": (r"^Estate Recovery", None),
    "s5_sign": (r"^Sign this application", None),
    "aa_employee": (r"^EMPLOYEE Information", None), "aa_employer": (r"^EMPLOYER Information", None),
    "aa_eligible": (r"^13\. Are you", None), "aa_waiting": (r"^13a\.", None), "aa_plan": (r"^Tell us about the health plan", None),
    "ab_name": (r"^1\. Name", None), "ab_tribe": (r"^2\. Member", None), "ab_ihs": (r"^3\. Has this", None), "ab_income": (r"^4\. Certain", None),
    "ac_want": (r"^You can give a trusted", None), "ac_powers": (r"^Select what you would like", None),
    "ac_rep_info": (r"^1\. Name of authorized", None), "ac_applicant_sign": (r"^9\. Your name", None),
    "ac_rep_sign": (r"^APPENDIX C", None),
    "ad_needed": (r"^APPENDIX D", None),
    "ad_checking": (r"^Checking accounts", None), "ad_savings": (r"^Savings accounts", None), "ad_vehicles": (r"^Vehicles", None),
    "ad_property": (r"^Property other", None), "ad_cd": (r"^Certificates of Deposit", None), "ad_investments": (r"^Annuities", None),
    "ad_life_insurance": (r"^Life or burial", None), "ad_burial": (r"^Money set aside", None), "ad_safe_deposit": (r"^Safe deposit", None),
    "ad_other": (r"^Other \(Please", None),
    "ae_want": (r"^APPENDIX E", None), "ae_choose": (r"^I choose the following", None),
}
for n in (1, 2, 3, 4): ANCHORS.update(person_anchors(n))

def find(page, rx, after=-1):
    for top, text in page_lines(page):
        if top > after and re.search(rx, text):
            return top
    return None

boxes, missing = {}, []
for f in spec["fields"]:
    a = ANCHORS.get(f["id"])
    if not a:
        missing.append(f["id"]); continue
    rx, xs = a
    page = f["page"]
    top = find(page, rx)
    if top is None:
        missing.append(f"{f['id']} (no match p{page})"); continue
    # bottom: the next line that starts another anchor or ends the page content
    anchor_rx = [ANCHORS[g["id"]][0] for g in spec["fields"] if g["page"] == page and g["id"] in ANCHORS] + [END]
    bottom = None
    for t, text in page_lines(page):
        if t > top + 2 and any(re.search(r, text) for r in anchor_rx):
            bottom = t; break
    bottom = bottom or 730
    x0, x1 = xs or (30, 584)
    boxes[f["id"]] = {"page": page, "x0": x0, "y0": round(top - 4, 1), "x1": x1, "y1": round(min(bottom - 3, 732), 1)}
json.dump(boxes, open(sys.argv[3], "w"), indent=1)
print(len(boxes), "boxes; missing:", missing)
