import type { Complaint } from "../types/grievance.ts";

export const DEMO_COMPLAINTS: Complaint[] = [
  {
    id: "C101",
    studentName: "Aarav Sharma",
    category: "Scholarship",
    description:
      "My Merit-cum-Means scholarship renewal for Semester 4 has been stuck at 'Institute Verification Pending' on the portal for 6 weeks. My tuition fee deadline is next Friday and no update has been posted on the notice board.",
    status: "Open",
    urgency: "High",
    priorityReason: "Tuition fee deadline next Friday after 6-week verification stall.",
    assignedDepartment: "Scholarship Cell",
    slaDeadline: "2026-11-26T17:00:00.000Z",
    createdAt: "2026-11-18T09:15:00.000Z",
    aiAnalysis: {
      summary:
        "Merit-cum-Means scholarship renewal for Semester 4 has remained stuck at 'Institute Verification Pending' for 6 weeks with an approaching tuition fee deadline and no public status notice.",
      category: "Scholarship",
      urgency: "High",
      urgencyRationale:
        "A 6-week verification stall coupled with an imminent Friday tuition fee deadline creates direct financial/registration risk for the student.",
      importantFacts: [
        "Scholarship scheme reported: Merit-cum-Means renewal (Semester 4).",
        "Portal status reported as 'Institute Verification Pending' for 6 weeks.",
        "Tuition fee deadline falls on the upcoming Friday with no notice-board update.",
      ],
      missingInformation: [
        "Scholarship application batch date and department forwarding confirmation.",
        "Whether tuition fee late-fine waiver applies while renewal verification is pending.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C104",
          similarityScore: 78,
          matchType: "Semantically Similar",
          similarityReason:
            "Both report multi-week scholarship portal verification stalls with missing status communication from Scholarship Cell.",
          commonSymptoms: [
            "Portal stuck at pending/not-forwarded status",
            "Missing acknowledgment or status notice",
          ],
          keyDifferences: [
            "C104 involves State Post-Matric hard-copy packet; C101 is Merit-cum-Means renewal.",
          ],
        },
        {
          complaintId: "C126",
          similarityScore: 68,
          matchType: "Related Pattern",
          similarityReason:
            "Also involves multi-week scholarship verification delay at the institute desk.",
          commonSymptoms: ["Institute-level verification queue delay"],
          keyDifferences: ["C126 involves AICTE Pragati bonafide bank-seeding."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "Department attendance/academic eligibility sheets may not have been forwarded in the expected batch format to the Scholarship Cell.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Portal remains at 'Institute Verification Pending' after 6 weeks, matching prior batch-handoff delays (C110).",
          contradictoryEvidence:
            "No batch rejection log is attached to this complaint, so the hold could also be an external state-portal sync delay.",
          verificationNeeded:
            "Inspect Scholarship Cell Semester 4 batch register and department forwarding log.",
        },
        {
          hypothesis:
            "Scholarship desk lacks a formal pre-deadline notice/SLA rule when institute verification spans more than 14 days.",
          isHypothesis: true,
          causeType: "Policy",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Complaint explicitly states no update was posted on the notice board before the tuition fee deadline.",
          contradictoryEvidence:
            "Notice could have been posted on an internal ERP circular missed by the student.",
          verificationNeeded:
            "Check notice board circulars and tuition fee deferral policy for pending scholarship students.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement:
            "Hypothesis: Scholarship renewal remains stuck at 'Institute Verification Pending' close to fee deadline.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: Institute verification sign-off was not completed within the 6-week window.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: Department-to-Scholarship Cell verification packets wait for manual batch reconciliation.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: Absence of a standardized intake checklist and 14-day escalation SLA for pending renewals.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Scholarship verification delay triggers fee deadline risk",
        steps: [
          "Verification stalled 6 weeks",
          "No status update posted",
          "Tuition fee deadline pressure & potential late fine",
        ],
        isHypothesis: true,
        note: "Hypothesized downstream impact across Scholarship Cell and Accounts & Fee Cell.",
      },
      confidenceLevel: "Medium",
      confidenceExplanation:
        "Moderate confidence based on clear symptom timeline and similar cohort cases, pending verification of Scholarship Cell batch logs.",
      recommendedImmediateAction:
        "Check Semester 4 Merit-cum-Means batch status in the Scholarship Cell register and issue a temporary fee-extension note if verification is still in queue.",
      longTermPreventionStrategy:
        "Publish weekly anonymized batch verification status updates and enforce a 48-hour department-to-desk handoff SLA.",
      suggestedResponsibleDepartment: "Scholarship Cell",
      analyzedAt: "2026-11-18T10:00:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C102",
    studentName: "Priya Nair",
    category: "Fees",
    description:
      "I paid the Rs. 4,500 semester examination fee through the campus payment portal using UPI. The amount was debited, but the portal timed out and still displays 'Fee Unpaid' without generating a receipt.",
    status: "Open",
    urgency: "High",
    priorityReason: "Payment debited via UPI without exam fee receipt or settlement.",
    assignedDepartment: "Accounts & Fee Cell",
    slaDeadline: "2026-11-24T17:00:00.000Z",
    createdAt: "2026-11-19T11:30:00.000Z",
    aiAnalysis: {
      summary:
        "Student paid Rs. 4,500 semester examination fee via UPI; bank debit occurred but the campus portal timed out, leaving status as 'Fee Unpaid' with no receipt.",
      category: "Fees",
      urgency: "High",
      urgencyRationale:
        "Confirmed financial debit combined with an 'Unpaid' exam fee status threatens exam registration and creates double-payment risk.",
      importantFacts: [
        "Amount debited: Rs. 4,500 for semester examination fee.",
        "Payment mode: UPI on campus payment portal.",
        "Portal timed out and continues to show 'Fee Unpaid' without a receipt.",
      ],
      missingInformation: [
        "UPI transaction reference number (UTR / TXN reference) and timestamp.",
        "Payment gateway settlement log entry for this transaction.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C105",
          similarityScore: 86,
          matchType: "Duplicate",
          similarityReason:
            "Identical gateway freeze after debit during exam fee payment resulting in missing clearance.",
          commonSymptoms: [
            "Bank debited during exam fee payment",
            "Portal shows unpaid / blocks hall ticket",
          ],
          keyDifferences: [
            "C105 includes TXN-88412 reference and explicitly reports hall ticket lock.",
          ],
        },
        {
          complaintId: "C108",
          similarityScore: 79,
          matchType: "Semantically Similar",
          similarityReason:
            "Also reports payment gateway 504 timeout after fee debit without receipt/ticket.",
          commonSymptoms: ["HTTP timeout after debit", "No receipt generated"],
          keyDifferences: ["C108 used netbanking and suffered a double debit."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "Payment gateway webhook/callback timed out before updating the campus ERP fee ledger after UPI settlement.",
          isHypothesis: true,
          causeType: "Technology",
          confidence: "High",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Portal timed out immediately post-UPI payment while bank debit succeeded, matching C105 and C108 gateway timeout symptoms.",
          contradictoryEvidence:
            "Gateway server logs have not yet been inspected; debit could also be pending auto-reversal at the UPI PSP.",
          verificationNeeded:
            "Match student's non-sensitive UPI reference ID against payment gateway settlement logs.",
        },
        {
          hypothesis:
            "Accounts & Fee Cell lacks an automated daily bank-to-ERP reconciliation script for failed callback transactions.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Status remains 'Fee Unpaid' without automatic settlement catch-up.",
          contradictoryEvidence:
            "Manual reconciliation may run only at end-of-week rather than daily.",
          verificationNeeded:
            "Confirm current gateway reconciliation schedule with Accounts & Fee Cell.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement:
            "Hypothesis: Portal shows 'Fee Unpaid' even though Rs. 4,500 was debited via UPI.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: The ERP ledger never received a confirmed payment callback before timing out.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: Payment gateway webhook handling lacks retry/polling reconciliation after timeouts.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: Missing automated gateway-to-ERP reconciliation job and timeout recovery flow.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Payment timeout cascades to exam registration block",
        steps: [
          "Payment gateway timeout",
          "No receipt & portal shows Fee Unpaid",
          "Hall ticket / exam registration risk",
        ],
        isHypothesis: true,
        note: "Hypothesized link between fee gateway failure and exam portal lock.",
      },
      confidenceLevel: "High",
      confidenceExplanation:
        "High confidence on pattern similarity with multiple exam-fee timeout reports; gateway settlement logs are still needed to confirm exact cause.",
      recommendedImmediateAction:
        "Request only the non-sensitive UPI transaction reference ID, reconcile against the gateway settlement report, and issue the exam fee receipt if settled.",
      longTermPreventionStrategy:
        "Deploy an automated 15-minute payment gateway polling reconciliation job and prevent duplicate debits during timeout states.",
      suggestedResponsibleDepartment: "Accounts & Fee Cell",
      analyzedAt: "2026-11-19T12:00:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C103",
    studentName: "Rohan Verma",
    category: "Infrastructure",
    description:
      "The ceiling-mounted projector in Lecture Hall LH-204 flickers heavily and shuts down automatically after 10 minutes with a red TEMP indicator light during morning classes.",
    status: "Open",
    urgency: "Medium",
    priorityReason: "Repeated lecture hall AV disruption affecting morning classes.",
    assignedDepartment: "Campus Maintenance & AV",
    slaDeadline: "2026-11-29T17:00:00.000Z",
    createdAt: "2026-11-20T08:45:00.000Z",
    aiAnalysis: {
      summary:
        "Ceiling projector in Lecture Hall LH-204 flickers and powers off after 10 minutes with a red TEMP warning indicator during morning lectures.",
      category: "Infrastructure",
      urgency: "Medium",
      urgencyRationale:
        "Disrupts daily morning instruction for an entire lecture hall, though it does not pose an immediate life-safety hazard.",
      importantFacts: [
        "Location identified: Lecture Hall LH-204.",
        "Symptom: Heavy flickering followed by automatic shutdown after ~10 minutes.",
        "Hardware indicator: Red TEMP indicator light turns on.",
      ],
      missingInformation: [
        "Date of last projector dust-filter cleaning and lamp hours logged.",
        "Whether ceiling fan/airflow around mount is obstructed.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C106",
          similarityScore: 76,
          matchType: "Related Pattern",
          similarityReason:
            "Occurs in the exact same room (LH-204) involving projector/AV display disruptions.",
          commonSymptoms: ["Lecture Hall LH-204 AV disruption"],
          keyDifferences: [
            "C106 was a loose wall HDMI port (resolved), whereas C103 shows thermal shutdown (red TEMP light).",
          ],
        },
        {
          complaintId: "C109",
          similarityScore: 54,
          matchType: "Related Pattern",
          similarityReason:
            "Another classroom projector maintenance gap (dim lamp & missing remote in SR-102).",
          commonSymptoms: ["Projector hardware degradation"],
          keyDifferences: ["Different room (SR-102) and symptom (dim lamp vs thermal trip)."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "Projector air intake filter or internal cooling fan in LH-204 may be clogged with dust, triggering thermal protection shutdown after 10 minutes.",
          isHypothesis: true,
          causeType: "Technology",
          confidence: "High",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Unit runs briefly (~10 minutes) before displaying a red TEMP indicator and shutting down.",
          contradictoryEvidence:
            "Electrical voltage fluctuation or failing lamp ballast could also mimic thermal trip behavior.",
          verificationNeeded:
            "Physical inspection of projector air filter, cooling fan RPM, and lamp hours in LH-204.",
        },
        {
          hypothesis:
            "Preventive AV hardware cleaning checklists may not be scheduled between semesters.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Multiple AV complaints across LH-204, SR-102, and SH-01 suggest reactive rather than scheduled servicing.",
          contradictoryEvidence:
            "Maintenance log could show recent servicing if the unit suffered sudden fan failure.",
          verificationNeeded:
            "Review Campus Maintenance & AV preventive checklist logs for LH-204.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement:
            "Hypothesis: Projector in LH-204 flickers and shuts down after 10 minutes with red TEMP light.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: Internal lamp temperature crosses safety threshold shortly after startup.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: Dust buildup or a stalled cooling fan restricts airflow through the ceiling mount.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: Lack of scheduled monthly AV filter cleaning and pre-semester thermal inspection.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Unserviced AV hardware disrupts classroom delivery",
        steps: [
          "Clogged filter / cooling fault",
          "Projector shuts down mid-lecture",
          "Faculty unable to cover visual/slide syllabus on schedule",
        ],
        isHypothesis: true,
        note: "Hypothesized link between room AV failure and lecture pacing.",
      },
      confidenceLevel: "Medium",
      confidenceExplanation:
        "Red TEMP indicator strongly points toward overheating, though physical technician check is required to distinguish dust/fan blockage from lamp ballast fault.",
      recommendedImmediateAction:
        "Inspect and clean the LH-204 projector air filter and cooling fan before tomorrow's morning slot, and keep a spare portable projector ready if replacement is needed.",
      longTermPreventionStrategy:
        "Institute a monthly pre-class AV hardware & thermal filter inspection checklist across all lecture halls.",
      suggestedResponsibleDepartment: "Campus Maintenance & AV",
      analyzedAt: "2026-11-20T09:15:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C104",
    category: "Scholarship",
    description:
      "I submitted my State Post-Matric scholarship hard-copy verification packet at the Scholarship Cell counter in October, but the portal still shows 'Not Forwarded by Institution'. No acknowledgment slip was issued at submission.",
    status: "Investigating",
    urgency: "High",
    priorityReason: "Missing counter acknowledgment slip risks state scholarship cutoff.",
    assignedDepartment: "Scholarship Cell",
    slaDeadline: "2026-12-03T17:00:00.000Z",
    createdAt: "2026-11-21T14:20:00.000Z",
    actionTaken: "Reviewing October intake batch register at Scholarship Cell counter.",
    adminNotes:
      "Scholarship Cell checking batch register for October counter submissions.",
  },
  {
    id: "C105",
    studentName: "Sneha Kulkarni",
    category: "Examination",
    description:
      "While paying the end-semester exam registration fee, the payment gateway froze after verification. My bank SMS confirmed debit with reference TXN-88412, yet the exam portal still locks my hall ticket download.",
    status: "Open",
    urgency: "Critical",
    priorityReason: "Critical: student hall ticket download is locked after confirmed payment debit.",
    assignedDepartment: "Examination Cell",
    slaDeadline: "2026-11-25T17:00:00.000Z",
    createdAt: "2026-11-22T16:10:00.000Z",
  },
  {
    id: "C106",
    studentName: "Vikram Patel",
    category: "Infrastructure",
    description:
      "In Lecture Hall LH-204, the wall-mounted HDMI input port connected to the projector is loose and shows 'No Signal' unless someone holds the cable upright throughout the lecture.",
    status: "Resolved",
    urgency: "Medium",
    assignedDepartment: "Campus Maintenance & AV",
    slaDeadline: "2026-11-27T17:00:00.000Z",
    createdAt: "2026-11-23T10:05:00.000Z",
    resolvedAt: "2026-11-26T15:30:00.000Z",
    actionTaken: "Maintenance replaced wall-plate HDMI coupler in LH-204 and tested with 2 laptops.",
    adminNotes:
      "Maintenance replaced the wall-plate HDMI coupler on Nov 26; signal verified.",
    studentFeedback: {
      rating: 5,
      comment: "Tested in morning lecture; HDMI connection is firm and signal stayed stable.",
      actuallyResolved: true,
      submittedAt: "2026-11-27T09:15:00.000Z",
    },
  },
  {
    id: "C107",
    category: "Scholarship",
    description:
      "My Minority Scholarship application was verified by my department mentor a month ago, but institute-level approval is still pending. Scholarship desk timings (11 AM–1 PM) clash directly with mandatory lab sessions.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-24T13:40:00.000Z",
  },
  {
    id: "C108",
    studentName: "Ananya Iyer",
    category: "Fees",
    description:
      "I attempted to pay the late exam fee via the netbanking option on the college fee portal. It returned an HTTP 504 timeout error twice and debited the fee twice, and no support ticket number was issued by the Accounts counter.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-25T15:55:00.000Z",
    adminNotes:
      "Accounts team reconciling gateway settlement logs from Nov 25.",
  },
  {
    id: "C109",
    studentName: "Kabir Mehta",
    category: "Infrastructure",
    description:
      "The projector in Seminar Room SR-102 is so dim that presentation slides are unreadable unless every room light is switched off, and the projector remote control has been missing for two weeks.",
    status: "Open",
    urgency: "Low",
    createdAt: "2026-11-26T09:25:00.000Z",
  },
  {
    id: "C110",
    studentName: "Meera Krishnan",
    category: "Scholarship",
    description:
      "My Central Sector scholarship hostel stipend was delayed by nearly two months because the attendance sheet uploaded by the department did not match the format expected by the scholarship desk.",
    status: "Resolved",
    urgency: "Medium",
    assignedDepartment: "Scholarship Cell",
    slaDeadline: "2026-11-30T17:00:00.000Z",
    createdAt: "2026-11-27T12:15:00.000Z",
    resolvedAt: "2026-11-29T16:45:00.000Z",
    actionTaken: "Department re-uploaded standardized attendance CSV; stipend batch cleared.",
    adminNotes:
      "Updated attendance CSV uploaded and verified; stipend batch released.",
    studentFeedback: {
      rating: 4,
      comment: "Portal status changed to Approved after attendance sheet re-upload.",
      actuallyResolved: true,
      submittedAt: "2026-11-30T09:00:00.000Z",
    },
    aiAnalysis: {
      summary:
        "Central Sector scholarship hostel stipend was delayed almost two months due to a format mismatch between the department-uploaded attendance sheet and the Scholarship Cell's required format.",
      category: "Scholarship",
      urgency: "Medium",
      urgencyRationale:
        "Nearly two-month stipend delay impacts student living expenses, though staff noted attendance re-upload and student confirmed portal approval.",
      importantFacts: [
        "Scheme: Central Sector scholarship hostel stipend.",
        "Delay duration reported: nearly two months.",
        "Department attendance sheet format did not match desk requirement.",
        "Student later rated resolution 4/5 and confirmed status changed to Approved.",
      ],
      missingInformation: [
        "Exact CSV column schema mismatch that caused initial rejection.",
        "Whether other students in the same department cohort experienced the same delay.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C101",
          similarityScore: 71,
          matchType: "Related Pattern",
          similarityReason:
            "Both involve institute/department scholarship verification stalls blocking disbursement.",
          commonSymptoms: ["Department-to-scholarship handoff delay"],
          keyDifferences: ["C101 is Merit-cum-Means renewal; C110 is Central Sector hostel stipend."],
        },
        {
          complaintId: "C104",
          similarityScore: 65,
          matchType: "Related Pattern",
          similarityReason: "Both highlight missing intake validation at Scholarship Cell.",
          commonSymptoms: ["Delayed institutional forwarding"],
          keyDifferences: ["C104 used physical packet vs. C110 CSV upload."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "Departments upload attendance registers using ad-hoc spreadsheet column layouts without a locked Scholarship Cell CSV template.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "High",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Complaint states the uploaded sheet did not match the expected format, and re-uploading a standardized CSV cleared the batch.",
          contradictoryEvidence:
            "A recent portal schema update at the scholarship desk could also have invalidated an older department template.",
          verificationNeeded:
            "Verify whether all academic departments received the latest standardized attendance CSV template.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement: "Hypothesis: Central Sector hostel stipend was delayed by two months.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: Scholarship desk rejected or stalled the department attendance file.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: File lacked standardized headers/validation and no immediate rejection alert reached the department.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: No shared validated CSV upload template with a 48-hour correction window.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Unformatted attendance upload stalls stipend payout",
        steps: [
          "Non-standard attendance sheet uploaded",
          "Silent rejection at Scholarship desk",
          "2-month stipend disbursement delay",
        ],
        isHypothesis: true,
        note: "Hypothesized handoff breakdown between Academic Dept and Scholarship Cell.",
      },
      confidenceLevel: "High",
      confidenceExplanation:
        "High confidence based on matching re-upload resolution note, while root template governance still needs department-wide verification.",
      recommendedImmediateAction:
        "Confirm no remaining students from the same department batch are stuck on the previous spreadsheet format.",
      longTermPreventionStrategy:
        "Mandate a single validated attendance CSV upload template with instant format checks and a 48-hour correction window.",
      suggestedResponsibleDepartment: "Scholarship Cell",
      analyzedAt: "2026-11-29T17:00:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C111",
    studentName: "Devansh Joshi",
    category: "Faculty / Timetable",
    description:
      "Operating Systems lab session on Thursdays is scheduled at the exact same time as the mandatory Data Structures tutorial for Section B, forcing students to miss attendance in one course every week.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Academic Dept / HOD",
    slaDeadline: "2026-11-22T17:00:00.000Z",
    createdAt: "2026-11-12T10:10:00.000Z",
  },
  {
    id: "C112",
    studentName: "Ishita Chatterjee",
    category: "Faculty / Timetable",
    description:
      "Internal evaluation rubrics and assignment grading feedback for Software Engineering (CS-302) have not been shared on the LMS even two weeks after mid-semester exams concluded.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    slaDeadline: "2026-12-02T17:00:00.000Z",
    createdAt: "2026-11-13T11:45:00.000Z",
    adminNotes:
      "Department coordinator requested faculty rubric upload by Dec 2.",
  },
  {
    id: "C113",
    category: "Wi-Fi / IT",
    description:
      "Campus student portal SSO login keeps throwing an 'Invalid Session Token' error every morning between 9:00 AM and 10:30 AM when students try to mark attendance or download notices.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "IT & Student Services",
    slaDeadline: "2026-11-23T17:00:00.000Z",
    createdAt: "2026-11-14T09:05:00.000Z",
    aiAnalysis: {
      summary:
        "Campus student portal SSO login repeatedly throws 'Invalid Session Token' between 9:00 AM and 10:30 AM, blocking attendance marking and notice downloads.",
      category: "Wi-Fi / IT",
      urgency: "High",
      urgencyRationale:
        "Peak morning window outage blocks multiple students from mandatory attendance marking and official campus notices.",
      importantFacts: [
        "Error message reported: 'Invalid Session Token' on SSO login.",
        "Recurrence window: every morning between 9:00 AM and 10:30 AM.",
        "Impacts attendance marking and notice downloads.",
      ],
      missingInformation: [
        "SSO authentication server CPU/session store error logs from 9:00–10:30 AM.",
        "Whether clock skew or session cache eviction occurs under peak load.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C156",
          similarityScore: 77,
          matchType: "Semantically Similar",
          similarityReason:
            "Both involve morning login session token drops during high campus concurrency.",
          commonSymptoms: ["Morning authentication/session failure", "Blocks academic tasks"],
          keyDifferences: ["C156 focuses on LMS quiz portal; C113 affects central SSO."],
        },
        {
          complaintId: "C138",
          similarityScore: 52,
          matchType: "Related Pattern",
          similarityReason: "Also involves campus web portal rendering/access failure.",
          commonSymptoms: ["Portal access failure"],
          keyDifferences: ["C138 is a blank PDF viewer issue rather than SSO token error."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "SSO token cache or Redis session store may be hitting connection/memory limits during the 9:00–10:30 AM morning login surge.",
          isHypothesis: true,
          causeType: "Technology",
          confidence: "High",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Errors cluster strictly during peak 9:00–10:30 AM attendance check-in hours with 'Invalid Session Token'.",
          contradictoryEvidence:
            "Load balancer sticky-session misconfiguration or NTP clock drift across auth nodes could also invalidate tokens.",
          verificationNeeded:
            "Inspect SSO server auth logs, session store eviction metrics, and load balancer stickiness settings.",
        },
        {
          hypothesis:
            "IT lacks automated peak-hour synthetic login monitoring before morning classes start.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Issue has persisted repeatedly every morning without proactive remediation.",
          contradictoryEvidence:
            "Monitoring may exist without alerting thresholds configured for 401/token errors.",
          verificationNeeded:
            "Review IT uptime monitoring and incident alert rules for SSO.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement:
            "Hypothesis: SSO portal throws 'Invalid Session Token' every morning between 9:00 and 10:30 AM.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: Issued authentication tokens fail validation on subsequent portal requests.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: Morning attendance login spikes overwhelm session storage or route across unsynced auth nodes.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: Undersized SSO session capacity or non-sticky multi-node load balancing under morning load.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Morning SSO failure blocks attendance & circulars",
        steps: [
          "Peak 9 AM login surge",
          "Invalid Session Token error",
          "Missed attendance marking & missed deadline notices",
        ],
        isHypothesis: true,
        note: "Hypothesized causal cascade affecting morning attendance workflows.",
      },
      confidenceLevel: "Medium",
      confidenceExplanation:
        "Time-bounded morning recurrence points toward peak-load session invalidation, pending confirmation from server logs.",
      recommendedImmediateAction:
        "Inspect SSO session store metrics and load-balancer sticky session configuration between 9:00 and 10:30 AM, and notify faculty of affected attendance windows.",
      longTermPreventionStrategy:
        "Provision centralized stateless/replicated token validation and run pre-semester load testing at peak morning concurrency.",
      suggestedResponsibleDepartment: "IT & Student Services",
      analyzedAt: "2026-11-15T09:30:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C114",
    studentName: "Nikhil Deshmukh",
    category: "Examination",
    description:
      "My Physics Lab internal marks are showing as 'AB' (Absent) on the semester grade preview even though I signed the lab attendance register and submitted my journal on Nov 5.",
    status: "Investigating",
    urgency: "High",
    assignedDepartment: "Examination Cell",
    slaDeadline: "2026-12-01T17:00:00.000Z",
    createdAt: "2026-11-14T14:30:00.000Z",
    adminNotes: "Exam cell cross-checking physical lab attendance sheet.",
  },
  {
    id: "C115",
    studentName: "Tanvi Malhotra",
    category: "Fees",
    description:
      "Hostel mess advance refund of Rs. 3,200 approved for final-year graduates in September has still not been credited or reflected on the student ledger.",
    status: "Open",
    urgency: "High",
    priorityReason: "Reopened by student after prior ledger closure failed to credit refund.",
    assignedDepartment: "Accounts & Fee Cell",
    slaDeadline: "2026-11-28T17:00:00.000Z",
    createdAt: "2026-11-15T08:50:00.000Z",
    studentFeedback: {
      rating: 2,
      comment: "Previously marked closed on ledger, but Rs. 3,200 refund has still not been credited.",
      actuallyResolved: false,
      submittedAt: "2026-11-26T10:20:00.000Z",
      reopened: true,
    },
  },
  {
    id: "C116",
    studentName: "Arjun Reddy",
    category: "Infrastructure",
    description:
      "Three ceiling fans and the smartboard power socket in Classroom CR-305 have been non-functional since Monday, making afternoon lectures uncomfortable.",
    status: "Resolved",
    urgency: "Medium",
    createdAt: "2026-11-15T13:15:00.000Z",
    resolvedAt: "2026-11-17T11:00:00.000Z",
    adminNotes: "Electrician replaced tripped MCB breaker and tested outlets.",
  },
  {
    id: "C117",
    category: "Wi-Fi / IT",
    description:
      "Girls Hostel Block B second-floor Wi-Fi access point disconnects every 15 minutes during evening hours, disrupting online quiz submissions and project uploads.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-16T19:20:00.000Z",
  },
  {
    id: "C118",
    studentName: "Siddharth Menon",
    category: "Examination",
    description:
      "Re-evaluation result for Semester 3 Mathematics-III applied 40 days ago still displays 'Under Scrutiny', preventing me from registering for backlog clearance.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-16T15:00:00.000Z",
  },
  {
    id: "C119",
    studentName: "Pooja Bansal",
    category: "Scholarship",
    description:
      "EBC fee concession form uploaded on the institutional portal shows 'Document Rejected: Blurry Scan' without specifying which attachment needs re-upload.",
    status: "Resolved",
    urgency: "Medium",
    createdAt: "2026-11-17T10:30:00.000Z",
    resolvedAt: "2026-11-19T14:00:00.000Z",
  },
  {
    id: "C120",
    studentName: "Karanveer Singh",
    category: "Faculty / Timetable",
    description:
      "Three consecutive extra classes for Analog Circuits were scheduled at 5:30 PM on short notice via WhatsApp without updating the official ERP timetable, causing bus commuters to miss transport.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-11-17T17:10:00.000Z",
    aiAnalysis: {
      summary:
        "Three consecutive extra Analog Circuits classes were scheduled at 5:30 PM on short WhatsApp notice without updating the official ERP timetable, causing commuters to miss campus buses.",
      category: "Faculty / Timetable",
      urgency: "Medium",
      urgencyRationale:
        "Repeated short-notice evening scheduling disrupts commuter students' transport access and attendance fairness.",
      importantFacts: [
        "Course mentioned: Analog Circuits.",
        "Three consecutive extra classes scheduled at 5:30 PM via WhatsApp.",
        "Official ERP timetable was not updated; bus commuters missed transport.",
      ],
      missingInformation: [
        "Campus bus evening departure schedule vs. 5:30 PM class end time.",
        "Whether attendance was marked mandatory for these ad-hoc sessions.",
      ],
      similarPreviousComplaints: [
        {
          complaintId: "C111",
          similarityScore: 68,
          matchType: "Related Pattern",
          similarityReason:
            "Both involve ERP timetable coordination gaps causing unavoidable student attendance conflicts.",
          commonSymptoms: ["Timetable scheduling conflict", "Forced missed attendance"],
          keyDifferences: [
            "C111 is a permanent lab/tutorial overlap; C120 is ad-hoc 5:30 PM WhatsApp scheduling.",
          ],
        },
        {
          complaintId: "C174",
          similarityScore: 66,
          matchType: "Related Pattern",
          similarityReason:
            "Both show uncoordinated informal announcements replacing official ERP timetable notices.",
          commonSymptoms: ["Missing official ERP schedule notice"],
          keyDifferences: ["C174 involves unannounced cancellations vs. C120 ad-hoc extra classes."],
        },
      ],
      possibleRootCauses: [
        {
          hypothesis:
            "Faculty may be using informal messaging apps for syllabus catch-up instead of the ERP timetable change workflow.",
          isHypothesis: true,
          causeType: "Process",
          confidence: "High",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Complaint explicitly reports WhatsApp notices without updates in the official ERP timetable.",
          contradictoryEvidence:
            "ERP timetable slot permissions might restrict faculty from logging evening classes directly.",
          verificationNeeded:
            "Verify ERP extra-class scheduling workflow and review department syllabus pacing.",
        },
        {
          hypothesis:
            "Department lacks a policy requiring 48–72 hour advance notice and transport-alignment checks before scheduling extra classes.",
          isHypothesis: true,
          causeType: "Policy",
          confidence: "Medium",
          verificationStatus: "Unverified",
          supportingEvidence:
            "Extra classes at 5:30 PM collided directly with student bus departures.",
          contradictoryEvidence:
            "Transport timing changes or late syllabus pressure could also drive late slots.",
          verificationNeeded:
            "Check Academic Dept extra-class notice policy and Transport evening bus timings.",
        },
      ],
      fiveWhysChain: [
        {
          stepLabel: "Problem",
          statement:
            "Hypothesis: Bus commuters missed transport due to short-notice 5:30 PM extra classes.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 1",
          statement:
            "Hypothesis: Extra sessions were announced on WhatsApp late in the day instead of the ERP.",
          isHypothesis: true,
        },
        {
          stepLabel: "Why 2",
          statement:
            "Hypothesis: No department rule requires 72-hour ERP notice or alignment with campus bus schedules.",
          isHypothesis: true,
        },
        {
          stepLabel: "Likely Root",
          statement:
            "Hypothesis: Absence of a formal extra-class scheduling SOP aligned with commuter bus timings.",
          isHypothesis: true,
        },
      ],
      linkedProblemsChain: {
        chainTitle: "Hypothesis: Uncoordinated extra classes cascade into transport exclusion",
        steps: [
          "Short-notice WhatsApp extra class at 5:30 PM",
          "ERP & Transport unnotified",
          "Commuter students miss evening bus or lose attendance",
        ],
        isHypothesis: true,
        note: "Hypothesized cross-department link between Academic scheduling and Transport.",
      },
      confidenceLevel: "High",
      confidenceExplanation:
        "Clear factual report of WhatsApp vs. ERP mismatch and commuter bus conflict; coordinator verification needed on syllabus backlog.",
      recommendedImmediateAction:
        "Ask the department coordinator to pause mandatory 5:30 PM ad-hoc sessions and share recorded lecture notes for commuters who missed transport.",
      longTermPreventionStrategy:
        "Require all extra/catch-up classes to be logged on the ERP timetable 72 hours ahead within campus bus operating hours.",
      suggestedResponsibleDepartment: "Academic Dept / HOD",
      analyzedAt: "2026-11-18T11:00:00.000Z",
      modelUsed: "gemini-2.5-flash (pre-analyzed demo)",
    },
  },
  {
    id: "C121",
    studentName: "Neha Gupta",
    category: "Fees",
    description:
      "Paid Rs. 1,200 library fine + transcript processing fee via campus UPI QR, amount debited from bank, but Accounts portal still blocks No-Dues clearance.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-18T12:40:00.000Z",
  },
  {
    id: "C122",
    studentName: "Rahul Tiwari",
    category: "Infrastructure",
    description:
      "Water cooler near the Mechanical Engineering workshop has warm, unfiltered water and a leaking drainage pipe creating a slippery floor hazard.",
    status: "Resolved",
    urgency: "High",
    createdAt: "2026-11-18T16:00:00.000Z",
    resolvedAt: "2026-11-19T18:30:00.000Z",
    adminNotes: "Plumbing & RO team replaced filter cartridge and drain elbow.",
  },
  {
    id: "C123",
    category: "Examination",
    description:
      "Hall ticket generated for Semester 5 lists an elective subject I dropped during the add/drop window in August instead of Cloud Computing.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-19T09:45:00.000Z",
    adminNotes: "Academic section verifying ERP elective enrollment log.",
  },
  {
    id: "C124",
    studentName: "Shruti Hegde",
    category: "Transport",
    description:
      "College bus Route 4 arrives 25 minutes late twice a week without live tracking updates, making morning lab students miss the 8:30 AM attendance cutoff.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-19T14:20:00.000Z",
  },
  {
    id: "C125",
    studentName: "Aditya Rao",
    category: "Faculty / Timetable",
    description:
      "Two lab batches in Computer Lab CL-102 have been merged without adding extra workstations, leaving 14 students sharing systems during graded practical assessments.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-20T11:15:00.000Z",
  },
  {
    id: "C126",
    studentName: "Simran Kaur",
    category: "Scholarship",
    description:
      "First-year AICTE Pragati scholarship bank-seeding verification status has not updated on the college portal despite submitting the bonafide certificate three weeks ago.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-20T15:30:00.000Z",
    adminNotes: "Scholarship desk checking bonafide batch verification queue.",
  },
  {
    id: "C127",
    studentName: "Manish Kumar",
    category: "Fees",
    description:
      "Installment 2 tuition fee receipt downloaded from the ERP displays someone else's enrollment number in the PDF header while showing my payment amount.",
    status: "Resolved",
    urgency: "High",
    createdAt: "2026-11-21T09:10:00.000Z",
    resolvedAt: "2026-11-22T12:20:00.000Z",
    adminNotes: "IT fixed PDF template binding cache issue; receipt regenerated.",
  },
  {
    id: "C128",
    category: "Library",
    description:
      "Central Library quiet reading zone power strips on the third floor have no electricity, leaving students unable to charge laptops during exam prep week.",
    status: "Resolved",
    urgency: "Low",
    createdAt: "2026-11-21T16:40:00.000Z",
    resolvedAt: "2026-11-23T10:15:00.000Z",
  },
  {
    id: "C129",
    studentName: "Ritika Saxena",
    category: "Examination",
    description:
      "Exam portal timed out with an HTTP 504 error right after submitting my supplementary exam fee via netbanking; bank debited Rs. 1,500 but form status remains 'Payment Incomplete'.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-22T10:25:00.000Z",
  },
  {
    id: "C130",
    studentName: "Varun Choudhary",
    category: "Infrastructure",
    description:
      "Projector audio output and ceiling speakers in Auditorium Seminar Hall SH-01 produce loud static buzzing whenever a laptop HDMI cable is plugged in.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-22T13:50:00.000Z",
  },
  {
    id: "C131",
    studentName: "Nandini Bose",
    category: "Faculty / Timetable",
    description:
      "Only 45% of the Digital Signal Processing syllabus has been covered with two weeks remaining before final exams, and no revision schedule has been announced.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-23T11:30:00.000Z",
    adminNotes: "HOD reviewing lecture plan and scheduling catch-up tutorials.",
  },
  {
    id: "C132",
    category: "Other",
    description:
      "Student ID card replacement portal shows 'Submitted' for 28 days with no pickup date or email update, blocking library book borrowing.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-23T15:10:00.000Z",
  },
  {
    id: "C133",
    studentName: "Harshvardhan Pillai",
    category: "Fees",
    description:
      "Education loan disbursement NEFT receipt submitted at the Accounts window 10 days ago has not been reconciled against my semester fee balance, triggering an automated late-fine alert.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-24T10:00:00.000Z",
  },
  {
    id: "C134",
    studentName: "Zoya Khan",
    category: "Scholarship",
    description:
      "Institute scholarship office closed 45 minutes before posted closing time on both Tuesday and Thursday, leaving students unable to submit biometric verification slips.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-24T16:15:00.000Z",
  },
  {
    id: "C135",
    studentName: "Pranav Kulkarni",
    category: "Examination",
    description:
      "Seating arrangement notice for Nov 28 morning exam was uploaded with duplicate room numbers for Batch A and Batch B, causing confusion 15 minutes before the test.",
    status: "Resolved",
    urgency: "Medium",
    createdAt: "2026-11-25T09:05:00.000Z",
    resolvedAt: "2026-11-25T13:30:00.000Z",
    adminNotes: "Exam controller issued revised seating PDF and SMS notice.",
  },
  {
    id: "C136",
    studentName: "Aishwarya Nambiar",
    category: "Faculty / Timetable",
    description:
      "Project guide allocation list for final-year Capstone projects has not been published for transfer students, delaying synopsis submission.",
    status: "Resolved",
    urgency: "Medium",
    createdAt: "2026-11-25T14:40:00.000Z",
    resolvedAt: "2026-11-27T11:20:00.000Z",
    adminNotes: "Project coordinator assigned guides to all 6 transfer students.",
  },
  {
    id: "C137",
    category: "Hostel",
    description:
      "Campus Hostel Block A backup generator failed to auto-switch during Tuesday night's power outage, leaving corridors dark for 40 minutes.",
    status: "Investigating",
    urgency: "Critical",
    priorityReason: "Critical safety impact: backup lighting outage across hostel corridors.",
    assignedDepartment: "Hostel & Campus Maintenance",
    slaDeadline: "2026-11-28T17:00:00.000Z",
    createdAt: "2026-11-26T08:15:00.000Z",
    actionTaken: "Electrical team inspecting ATS relay switch and battery bank.",
    adminNotes: "Electrical maintenance testing ATS relay switch.",
  },
  {
    id: "C138",
    studentName: "Gaurav Mishra",
    category: "Other",
    description:
      "Campus mobile app and web portal both fail to load academic calendar PDFs on mobile browsers, showing a blank white viewer.",
    status: "Resolved",
    urgency: "Low",
    createdAt: "2026-11-26T17:00:00.000Z",
    resolvedAt: "2026-11-28T10:00:00.000Z",
  },
  {
    id: "C139",
    studentName: "Riya Sengupta",
    category: "Fees",
    description:
      "Paid Rs. 2,000 convocation registration fee twice after the portal froze on the payment gateway redirect; no automated refund or ticket number generated.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-27T11:45:00.000Z",
  },
  {
    id: "C140",
    studentName: "Omkar Bhosale",
    category: "Placement",
    description:
      "Afternoon Microprocessors lab timings overlap with the placement pre-talk slot scheduled by the Training & Placement cell for third-year students.",
    status: "Open",
    urgency: "Low",
    createdAt: "2026-11-28T09:30:00.000Z",
  },

  // --- C141 to C180: Expanded Problem Areas across Sept, Oct, Nov 2026 ---
  // Hostel (C141-C147): water supply cuts, broken geysers, mess food quality, room allotment delays
  {
    id: "C141",
    studentName: "Samarth Kulkarni",
    category: "Hostel",
    description:
      "Hostel Block A third-floor overhead water supply stops every morning between 7:00 AM and 9:30 AM without prior tanker schedule notice, making residents miss early classes.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Hostel & Campus Maintenance",
    slaDeadline: "2026-11-27T17:00:00.000Z",
    createdAt: "2026-11-16T07:30:00.000Z",
  },
  {
    id: "C142",
    category: "Hostel",
    description:
      "Water supply pressure in Boys Hostel Block C drops to zero after 8:00 AM daily due to pump tripping, leaving bathrooms unusable for nearly 60 hostel students.",
    status: "Investigating",
    urgency: "High",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-10-18T08:15:00.000Z",
    adminNotes: "Plumbing & pump operator checking Block C booster float valve.",
  },
  {
    id: "C143",
    studentName: "Niharika Joshi",
    category: "Hostel",
    description:
      "Three solar/electric geysers in Girls Hostel Block B wing 2 have been non-functional for 10 days, leaving residents without hot water during early winter mornings.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-11-10T07:50:00.000Z",
  },
  {
    id: "C144",
    studentName: "Yashwant Rao",
    category: "Hostel",
    description:
      "Broken geyser thermostat in Hostel Block A bathroom 4 trips the corridor circuit breaker every time it is switched on.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-10-28T06:45:00.000Z",
    resolvedAt: "2026-10-30T14:20:00.000Z",
    actionTaken: "Replaced geyser thermostat element and inspected ELCB breaker in Block A.",
  },
  {
    id: "C145",
    category: "Hostel",
    description:
      "Central Hostel Mess dinner chapatis and dal were served lukewarm and undercooked twice this week, and the mess feedback register at the dining counter was locked.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-10-08T20:15:00.000Z",
    adminNotes: "Hostel mess committee scheduled unannounced kitchen hygiene check.",
  },
  {
    id: "C146",
    studentName: "Kritika Sen",
    category: "Hostel",
    description:
      "Mess food quality in Block B deteriorated sharply after vendor rotation; stale breakfast items and unclean drinking glasses were reported by 12 students.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-11-21T09:10:00.000Z",
  },
  {
    id: "C147",
    studentName: "Harshita Tiwari",
    category: "Hostel",
    description:
      "First-year hostel room allotment portal still shows 'Waitlist Pending' two weeks after tuition and hostel caution deposit payment cleared.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "Hostel & Campus Maintenance",
    createdAt: "2026-09-07T11:20:00.000Z",
    resolvedAt: "2026-09-10T16:40:00.000Z",
    actionTaken: "Reconciled hostel deposit batch and finalized room allotment list for late entrants.",
  },

  // Library (C148-C153): missing books, closed on exam days, slow e-resource login
  {
    id: "C148",
    studentName: "Kunal Deshpande",
    category: "Library",
    description:
      "OPAC catalog marks 4 copies of 'Computer Networks (Tanenbaum)' as Available on shelf CS-12, but all copies are missing from the racks for three weeks.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Central Library",
    createdAt: "2026-10-14T11:30:00.000Z",
  },
  {
    id: "C149",
    category: "Library",
    description:
      "Reference textbooks for Thermodynamics and Machine Design listed in the library catalog are missing from shelves without overdue recall notices.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Central Library",
    createdAt: "2026-09-22T15:10:00.000Z",
    adminNotes: "Library staff auditing unreturned faculty/reference shelf tags.",
  },
  {
    id: "C150",
    studentName: "Sanya Mirza",
    category: "Library",
    description:
      "Central Library reading hall was locked at 6:00 PM on Saturday ahead of mid-semester exam days despite notice promising extended 10:00 PM exam hours.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "Central Library",
    createdAt: "2026-10-10T18:20:00.000Z",
    resolvedAt: "2026-10-12T10:00:00.000Z",
    actionTaken: "Restored extended 10 PM reading hall staffing roster for all exam weeks.",
  },
  {
    id: "C151",
    category: "Library",
    description:
      "Library closed unexpectedly on Sunday preceding Monday final practical exams, leaving hostel students without quiet study access.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Central Library",
    createdAt: "2026-11-23T10:15:00.000Z",
  },
  {
    id: "C152",
    studentName: "Raghavendra Iyer",
    category: "Library",
    description:
      "IEEE Xplore and Springer e-resource remote login takes over 90 seconds to authenticate and frequently drops back to the library login screen.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Central Library",
    createdAt: "2026-11-05T16:40:00.000Z",
  },
  {
    id: "C153",
    studentName: "Aditi Joshi",
    category: "Library",
    description:
      "Campus digital library proxy server gives '502 Bad Gateway' and slow e-resource login timeouts during evening dissertation research hours.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Central Library",
    createdAt: "2026-09-29T19:05:00.000Z",
    adminNotes: "Library IT checking EZProxy certificate and bandwidth cap.",
  },

  // Wi-Fi / IT (C154-C159): campus Wi-Fi drops, LMS login failures, e-mail ID creation delays
  {
    id: "C154",
    studentName: "Pratiksha More",
    category: "Wi-Fi / IT",
    description:
      "Academic Block 2 Wi-Fi SSID drops packet connectivity every 10 minutes during afternoon labs, disconnecting cloud IDE sessions.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "IT & Student Services",
    createdAt: "2026-11-11T14:25:00.000Z",
  },
  {
    id: "C155",
    category: "Wi-Fi / IT",
    description:
      "Campus Wi-Fi in Lecture Hall LH-204 and ground-floor corridor shows full signal bars but assigns no DHCP IP address to student laptops.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "IT & Student Services",
    createdAt: "2026-10-05T10:50:00.000Z",
    resolvedAt: "2026-10-06T16:10:00.000Z",
    actionTaken: "IT expanded VLAN DHCP lease pool for Academic Block 1 & LH-204.",
  },
  {
    id: "C156",
    studentName: "Mohit Sharma",
    category: "Wi-Fi / IT",
    description:
      "Moodle LMS login fails with 'Authentication Plugin Timeout' right before scheduled online quiz windows, locking students out for 15 minutes.",
    status: "Open",
    urgency: "Critical",
    priorityReason: "Critical: LMS login outage locks students out during timed graded quizzes.",
    assignedDepartment: "IT & Student Services",
    slaDeadline: "2026-11-26T17:00:00.000Z",
    createdAt: "2026-11-17T09:40:00.000Z",
  },
  {
    id: "C157",
    category: "Wi-Fi / IT",
    description:
      "LMS login page resets password error loops for newly enrolled lateral-entry students trying to upload lab assignments.",
    status: "Investigating",
    urgency: "High",
    assignedDepartment: "IT & Student Services",
    createdAt: "2026-10-20T12:15:00.000Z",
    adminNotes: "IT syncing lateral-entry enrollment table with LDAP directory.",
  },
  {
    id: "C158",
    studentName: "Shubham Verma",
    category: "Wi-Fi / IT",
    description:
      "Official college e-mail ID creation for first-year CSE students is delayed by 4 weeks after admission, blocking GitHub Education and internship forms.",
    status: "Resolved",
    urgency: "Medium",
    assignedDepartment: "IT & Student Services",
    createdAt: "2026-09-12T11:00:00.000Z",
    resolvedAt: "2026-09-16T15:30:00.000Z",
    actionTaken: "IT bulk-provisioned domain email accounts for 180 first-year admissions.",
  },
  {
    id: "C159",
    category: "Wi-Fi / IT",
    description:
      "Institutional e-mail ID creation request submitted at admission desk 22 days ago still shows pending, preventing placement portal registration.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "IT & Student Services",
    createdAt: "2026-11-08T10:30:00.000Z",
  },

  // Transport (C160-C164): bus delays, route changes without notice
  {
    id: "C160",
    studentName: "Pallavi Nair",
    category: "Transport",
    description:
      "Campus bus Route 7 arrives 30 minutes late on rainy mornings with no SMS alert, forcing students to miss first-period practicals.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Transport & Logistics",
    createdAt: "2026-10-22T08:55:00.000Z",
  },
  {
    id: "C161",
    category: "Transport",
    description:
      "Evening shuttle Bus Route 2 departs 10 minutes early or skips the City Square pickup stop, leaving 18 students stranded after 5:00 PM labs.",
    status: "Investigating",
    urgency: "High",
    assignedDepartment: "Transport & Logistics",
    createdAt: "2026-11-15T17:35:00.000Z",
    adminNotes: "Transport officer verifying GPS departure logs for Route 2.",
  },
  {
    id: "C162",
    studentName: "Vivek Kulkarni",
    category: "Transport",
    description:
      "Bus Route 4 pickup point was shifted two blocks away without any notice on the portal or notice board, causing multiple commuters to miss the bus.",
    status: "Resolved",
    urgency: "Medium",
    assignedDepartment: "Transport & Logistics",
    createdAt: "2026-09-18T08:20:00.000Z",
    resolvedAt: "2026-09-20T12:00:00.000Z",
    actionTaken: "Restored designated Route 4 pickup point and enabled 24-hour SMS route alerts.",
  },
  {
    id: "C163",
    studentName: "Neha Kulkarni",
    category: "Transport",
    description:
      "Afternoon return route for Bus Route 6 was merged with Route 9 without prior announcement, leaving standing passengers overcrowded.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Transport & Logistics",
    createdAt: "2026-11-24T17:20:00.000Z",
  },
  {
    id: "C164",
    category: "Transport",
    description:
      "Morning campus bus Route 3 frequently breaks down mid-route with no backup vehicle dispatched for 45 minutes.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Transport & Logistics",
    createdAt: "2026-10-03T09:10:00.000Z",
  },

  // Placement (C165-C170): eligibility list errors, company schedule clashes with exams
  {
    id: "C165",
    studentName: "Rishabh Jain",
    category: "Placement",
    description:
      "Placement portal eligibility list for FinCorp drive marks my CGPA as 6.8 instead of my updated 7.9 grade sheet after summer revaluation, blocking application.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Training & Placement Cell",
    slaDeadline: "2026-11-27T17:00:00.000Z",
    createdAt: "2026-11-19T13:15:00.000Z",
  },
  {
    id: "C166",
    category: "Placement",
    description:
      "Final-year eligibility list for campus recruitment omitted 9 students with cleared backlogs because the T&P spreadsheet had not synced with October Exam Cell results.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "Training & Placement Cell",
    createdAt: "2026-10-26T14:45:00.000Z",
    resolvedAt: "2026-10-28T11:30:00.000Z",
    actionTaken: "T&P re-imported verified Exam Cell CGPA sheet and extended drive deadline by 48 hours.",
  },
  {
    id: "C167",
    studentName: "Sonalika Das",
    category: "Placement",
    description:
      "Eligibility filter on the placement portal wrongly excludes Diploma-to-Degree lateral entrants who meet the 7.5 CGPA cutoff.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Training & Placement Cell",
    createdAt: "2026-11-04T11:20:00.000Z",
    adminNotes: "T&P checking lateral-entry semester credit mapping in portal script.",
  },
  {
    id: "C168",
    studentName: "Tejas Pawar",
    category: "Placement",
    description:
      "CloudSystems campus coding test and interviews are scheduled on Nov 29 at the exact same hour as our Semester 7 end-semester Machine Learning exam.",
    status: "Open",
    urgency: "Critical",
    priorityReason: "Critical: Placement drive slot clashes directly with scheduled university exam.",
    assignedDepartment: "Training & Placement Cell",
    createdAt: "2026-11-23T15:00:00.000Z",
  },
  {
    id: "C169",
    category: "Placement",
    description:
      "Pre-placement aptitude test for AlphaTech clashes with mandatory mid-semester practical vivas for ECE batch B, risking zero marks in one.",
    status: "Investigating",
    urgency: "High",
    assignedDepartment: "Training & Placement Cell",
    createdAt: "2026-10-12T10:40:00.000Z",
    adminNotes: "T&P coordinating alternate viva/interview slot with ECE HOD.",
  },
  {
    id: "C170",
    studentName: "Ankita Deshmukh",
    category: "Placement",
    description:
      "Company technical interview schedule announced only 12 hours ahead clashes with morning university theory exam slot.",
    status: "Resolved",
    urgency: "High",
    assignedDepartment: "Training & Placement Cell",
    createdAt: "2026-09-25T16:15:00.000Z",
    resolvedAt: "2026-09-26T10:00:00.000Z",
    actionTaken: "Arranged afternoon interview batch with recruiter after morning theory exam.",
  },

  // Faculty / Timetable (C171-C175): class clashes, missing lecture notes, unannounced cancellations
  {
    id: "C171",
    studentName: "Saurabh Mishra",
    category: "Faculty / Timetable",
    description:
      "Elective Cloud Computing lecture in CR-201 overlaps with Compiler Design lab for Batch C on Tuesdays, creating mandatory attendance clashes.",
    status: "Open",
    urgency: "High",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-10-06T09:50:00.000Z",
  },
  {
    id: "C172",
    category: "Faculty / Timetable",
    description:
      "Unit 3 and Unit 4 lecture notes and solved numerical sheets for Control Systems have not been uploaded to LMS even a month after lectures finished.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-11-09T14:15:00.000Z",
  },
  {
    id: "C173",
    studentName: "Lavanya Krishnan",
    category: "Faculty / Timetable",
    description:
      "Missing lecture notes and practical manual PDFs on LMS for Database Management Systems leave students unable to prepare for upcoming practicals.",
    status: "Resolved",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-09-15T12:30:00.000Z",
    resolvedAt: "2026-09-18T11:00:00.000Z",
    actionTaken: "Course instructor uploaded complete Units 1–4 slides and lab manual PDFs to LMS.",
  },
  {
    id: "C174",
    studentName: "Deepak Yadav",
    category: "Faculty / Timetable",
    description:
      "Morning 8:30 AM Engineering Mathematics lecture was cancelled three times this month with zero prior announcement, leaving commuters waiting outside LH-101.",
    status: "Open",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-11-12T09:00:00.000Z",
  },
  {
    id: "C175",
    category: "Faculty / Timetable",
    description:
      "Unannounced cancellation of afternoon Embedded Systems lab twice in a row without rescheduling notice disrupted project hardware testing.",
    status: "Investigating",
    urgency: "Medium",
    assignedDepartment: "Academic Dept / HOD",
    createdAt: "2026-10-29T15:20:00.000Z",
    adminNotes: "HOD asked course faculty to log cancellations 24 hours ahead on ERP.",
  },

  // Safety & Security (C176-C180): poor lighting, unsafe entry points -> routed directly to Grievance Coordinator, confidential
  {
    id: "C176",
    category: "Safety & Security",
    description:
      "Four pathway streetlights between Girls Hostel Block B and the Central Library have been broken for two weeks, leaving the walkway completely dark after 6:30 PM.",
    status: "Open",
    urgency: "Critical",
    priorityReason: "Critical confidential safety hazard: unlit evening student pathway.",
    assignedDepartment: "Grievance Coordinator",
    confidential: true,
    slaDeadline: "2026-11-26T17:00:00.000Z",
    createdAt: "2026-11-20T19:45:00.000Z",
  },
  {
    id: "C177",
    category: "Safety & Security",
    description:
      "Rear perimeter gate near Mechanical Workshop stays unlocked without a security guard or CCTV coverage after 7:00 PM, creating an unsafe campus entry point.",
    status: "Investigating",
    urgency: "Critical",
    priorityReason: "Critical safety routing: unmanned and unmonitored rear campus gate after dark.",
    assignedDepartment: "Grievance Coordinator",
    confidential: true,
    slaDeadline: "2026-11-29T17:00:00.000Z",
    createdAt: "2026-11-18T20:10:00.000Z",
    adminNotes: "Grievance Coordinator inspecting guard roster and perimeter lock log.",
  },
  {
    id: "C178",
    category: "Safety & Security",
    description:
      "Basement parking ramp and stairwell behind Academic Block 3 have poor lighting and no functioning emergency intercom button.",
    status: "Open",
    urgency: "High",
    priorityReason: "High confidential safety risk: unlit basement parking stairwell.",
    assignedDepartment: "Grievance Coordinator",
    confidential: true,
    createdAt: "2026-10-24T18:50:00.000Z",
  },
  {
    id: "C179",
    category: "Safety & Security",
    description:
      "North hostel pedestrian entry turnstile reader is jammed open and visitors enter without ID badge verification during evening hours.",
    status: "Resolved",
    urgency: "High",
    priorityReason: "Safety routing: unverified evening pedestrian entry access.",
    assignedDepartment: "Grievance Coordinator",
    confidential: true,
    createdAt: "2026-09-21T20:05:00.000Z",
    resolvedAt: "2026-09-23T17:00:00.000Z",
    actionTaken: "Repaired turnstile badge lock and stationed evening security guard at north gate.",
  },
  {
    id: "C180",
    category: "Safety & Security",
    description:
      "Poor lighting around Bus Bay 2 and broken boundary wall fencing near the sports ground raise safety concerns for late-evening commuters.",
    status: "Open",
    urgency: "High",
    priorityReason: "High confidential safety concern near evening bus bay.",
    assignedDepartment: "Grievance Coordinator",
    confidential: true,
    createdAt: "2026-11-27T19:15:00.000Z",
  },
];
