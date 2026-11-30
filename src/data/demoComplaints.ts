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
    createdAt: "2026-11-18T09:15:00.000Z",
  },
  {
    id: "C102",
    studentName: "Priya Nair",
    category: "Fees",
    description:
      "I paid the Rs. 4,500 semester examination fee through the campus payment portal using UPI. The amount was debited, but the portal timed out and still displays 'Fee Unpaid' without generating a receipt.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-19T11:30:00.000Z",
  },
  {
    id: "C103",
    studentName: "Rohan Verma",
    category: "Infrastructure",
    description:
      "The ceiling-mounted projector in Lecture Hall LH-204 flickers heavily and shuts down automatically after 10 minutes with a red TEMP indicator light during morning classes.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-20T08:45:00.000Z",
  },
  {
    id: "C104",
    category: "Scholarship",
    description:
      "I submitted my State Post-Matric scholarship hard-copy verification packet at the Scholarship Cell counter in October, but the portal still shows 'Not Forwarded by Institution'. No acknowledgment slip was issued at submission.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-21T14:20:00.000Z",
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
    urgency: "High",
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
    createdAt: "2026-11-23T10:05:00.000Z",
    resolvedAt: "2026-11-26T15:30:00.000Z",
    adminNotes:
      "Maintenance replaced the wall-plate HDMI coupler on Nov 26; signal verified.",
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
    createdAt: "2026-11-27T12:15:00.000Z",
    resolvedAt: "2026-11-29T16:45:00.000Z",
    adminNotes:
      "Updated attendance CSV uploaded and verified; stipend batch released.",
  },
  {
    id: "C111",
    studentName: "Devansh Joshi",
    category: "Faculty",
    description:
      "Operating Systems lab session on Thursdays is scheduled at the exact same time as the mandatory Data Structures tutorial for Section B, forcing students to miss attendance in one course every week.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-12T10:10:00.000Z",
  },
  {
    id: "C112",
    studentName: "Ishita Chatterjee",
    category: "Faculty",
    description:
      "Internal evaluation rubrics and assignment grading feedback for Software Engineering (CS-302) have not been shared on the LMS even two weeks after mid-semester exams concluded.",
    status: "Investigating",
    urgency: "Medium",
    createdAt: "2026-11-13T11:45:00.000Z",
    adminNotes:
      "Department coordinator requested faculty rubric upload by Dec 2.",
  },
  {
    id: "C113",
    category: "Other",
    description:
      "Campus student portal SSO login keeps throwing an 'Invalid Session Token' error every morning between 9:00 AM and 10:30 AM when students try to mark attendance or download notices.",
    status: "Open",
    urgency: "High",
    createdAt: "2026-11-14T09:05:00.000Z",
  },
  {
    id: "C114",
    studentName: "Nikhil Deshmukh",
    category: "Examination",
    description:
      "My Physics Lab internal marks are showing as 'AB' (Absent) on the semester grade preview even though I signed the lab attendance register and submitted my journal on Nov 5.",
    status: "Investigating",
    urgency: "High",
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
    urgency: "Medium",
    createdAt: "2026-11-15T08:50:00.000Z",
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
    category: "Other",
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
    category: "Faculty",
    description:
      "Three consecutive extra classes for Analog Circuits were scheduled at 5:30 PM on short notice via WhatsApp without updating the official ERP timetable, causing bus commuters to miss transport.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-17T17:10:00.000Z",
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
    category: "Other",
    description:
      "College bus Route 4 arrives 25 minutes late twice a week without live tracking updates, making morning lab students miss the 8:30 AM attendance cutoff.",
    status: "Open",
    urgency: "Medium",
    createdAt: "2026-11-19T14:20:00.000Z",
  },
  {
    id: "C125",
    studentName: "Aditya Rao",
    category: "Faculty",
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
    category: "Other",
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
    category: "Faculty",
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
    category: "Faculty",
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
    category: "Infrastructure",
    description:
      "Campus Hostel Block A backup generator failed to auto-switch during Tuesday night's power outage, leaving corridors dark for 40 minutes.",
    status: "Investigating",
    urgency: "High",
    createdAt: "2026-11-26T08:15:00.000Z",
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
    category: "Faculty",
    description:
      "Afternoon Microprocessors lab timings overlap with the placement pre-talk slot scheduled by the Training & Placement cell for third-year students.",
    status: "Open",
    urgency: "Low",
    createdAt: "2026-11-28T09:30:00.000Z",
  },
];
