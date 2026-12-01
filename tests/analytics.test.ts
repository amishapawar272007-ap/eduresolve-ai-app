import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEMO_COMPLAINTS } from "../src/data/demoComplaints.ts";
import {
  buildAnonymizedPublicBoardItems,
  buildLinkedProblemsChain,
  computeRootCauseTypeBreakdown,
  computeSeasonalSpikeCalendar,
  evaluateFixTracker,
  getEscalationLadderInfo,
  getPlaybookForCategory,
  hasStudentDistressFlag,
  isConfidentialComplaint,
  searchComplaintsAndGroups,
} from "../src/lib/analytics.ts";
import { groupSimilarComplaints } from "../src/lib/grouping.ts";
import { detectSensitiveInput, sanitizeUntrustedText } from "../src/lib/privacy.ts";
import {
  COMPLAINT_CATEGORIES,
  type Complaint,
  type FixTrackerRecord,
} from "../src/types/grievance.ts";

describe("Dataset & Pre-Analysed Demo Integrity", () => {
  it("contains 80 complaints (C101–C180) with every category represented (>0)", () => {
    assert.equal(DEMO_COMPLAINTS.length, 80);
    const ids = new Set(DEMO_COMPLAINTS.map((c) => c.id));
    assert.equal(ids.has("C101"), true);
    assert.equal(ids.has("C140"), true);
    assert.equal(ids.has("C141"), true);
    assert.equal(ids.has("C180"), true);

    for (const category of COMPLAINT_CATEGORIES) {
      const count = DEMO_COMPLAINTS.filter((c) => c.category === category).length;
      assert.ok(count > 0, `Category ${category} must have at least 1 complaint`);
    }
  });

  it("pre-stores complete AI analyses for C101, C102, C103, C110, C120, and C113", () => {
    const expectedIds = ["C101", "C102", "C103", "C110", "C120", "C113"];
    const analyzed = DEMO_COMPLAINTS.filter((c) => Boolean(c.aiAnalysis));
    assert.equal(analyzed.length, 6);
    for (const id of expectedIds) {
      const item = DEMO_COMPLAINTS.find((c) => c.id === id);
      assert.ok(item?.aiAnalysis, `${id} should have pre-stored AI analysis`);
      assert.ok(
        item.aiAnalysis.possibleRootCauses.every(
          (rc) => rc.isHypothesis === true && Boolean(rc.causeType)
        ),
        `${id} hypotheses must be tagged and flagged as hypotheses`
      );
    }
  });

  it("routes Safety & Security complaints confidentially to Grievance Coordinator", () => {
    const safety = DEMO_COMPLAINTS.filter(
      (c) => c.category === "Safety & Security"
    );
    assert.ok(safety.length >= 4);
    for (const item of safety) {
      assert.equal(isConfidentialComplaint(item), true);
      assert.equal(item.assignedDepartment, "Grievance Coordinator");
    }
  });
});

describe("Privacy Filter & Multilingual Edge Cases", () => {
  it("allows legitimate payment references like TXN-88412 and ORD-202611", () => {
    const check = detectSensitiveInput(
      "My semester fee payment failed with reference TXN-88412 and order ORD-202611, hall ticket still locked."
    );
    assert.equal(check.detected, false);
    assert.deepEqual(check.reasons, []);
  });

  it("blocks 12-digit national IDs, OTPs, passwords, and 16-digit card numbers", () => {
    assert.equal(
      detectSensitiveInput("My Aadhaar is 1234 5678 9012 please check").detected,
      true
    );
    assert.equal(
      detectSensitiveInput("My OTP is 482910 for fee login").detected,
      true
    );
    assert.equal(
      detectSensitiveInput("My portal password is secret99").detected,
      true
    );
    assert.equal(
      detectSensitiveInput("Card 4111-2222-3333-4444 was charged twice").detected,
      true
    );
  });

  it("preserves Hindi Devanagari UTF-8 complaint text cleanly", () => {
    const hindiText =
      "छात्रवृत्ति आवेदन पिछले 5 सप्ताह से लंबित है और परीक्षा शुल्क की अंतिम तिथि कल है।";
    const sanitized = sanitizeUntrustedText(hindiText);
    assert.equal(sanitized, hindiText);
    assert.equal(detectSensitiveInput(sanitized).detected, false);
  });
});

describe("Grouping, Confidential Isolation & Unseen Topics", () => {
  it("excludes Safety & Security from normal clusters and estimates affected students", () => {
    const groups = groupSimilarComplaints(DEMO_COMPLAINTS);
    assert.ok(groups.length >= 6);

    const safetyIds = new Set(
      DEMO_COMPLAINTS.filter((c) => isConfidentialComplaint(c)).map((c) => c.id)
    );
    for (const group of groups) {
      for (const id of group.complaintIds) {
        assert.equal(
          safetyIds.has(id),
          false,
          `Confidential complaint ${id} leaked into group ${group.id}`
        );
      }
      assert.ok(
        (group.estimatedStudentsAffected ?? 0) >= group.complaintIds.length,
        `Group ${group.id} should compute estimatedStudentsAffected`
      );
      assert.equal(group.commonCauseVerified, false);
    }
  });

  it("leaves a genuinely unseen complaint topic ungrouped instead of forcing it into an existing group", () => {
    const unseen: Complaint = {
      id: "C999",
      category: "Other",
      description:
        "The solar bicycle charging dock near the botanical observatory terrace requires a keycard that alumni affairs stopped issuing.",
      status: "Open",
      urgency: "Low",
      createdAt: "2026-11-29T10:00:00.000Z",
    };

    const groups = groupSimilarComplaints([unseen, ...DEMO_COMPLAINTS]);
    const assignedToUnseen = groups.filter((g) =>
      g.complaintIds.includes("C999")
    );
    assert.equal(assignedToUnseen.length, 0);
  });
});

describe("Analytics Features: Fix Tracker, Escalation, Distress, Search, Playbooks & Chains", () => {
  it("evaluates Fix Tracker with before/after counts and holding vs failed states", () => {
    const groups = groupSimilarComplaints(DEMO_COMPLAINTS);
    const examGroup = groups.find((g) => g.id === "GRP-EXAM-FEE");
    assert.ok(examGroup);

    const holdingTracker: FixTrackerRecord = {
      id: "FIX-TEST-HOLD",
      groupId: examGroup.id,
      groupTitle: examGroup.title,
      actionTitle: "Deployed gateway callback reconciler",
      markedDoneAt: "2026-12-30T00:00:00.000Z",
    };
    const holdEval = evaluateFixTracker(
      holdingTracker,
      DEMO_COMPLAINTS,
      groups,
      new Date("2026-12-31T00:00:00.000Z").getTime()
    );
    assert.equal(holdEval.status, "holding");
    assert.equal(holdEval.label, "Fix holding");
    assert.equal(holdEval.afterCount, 0);
    assert.ok(holdEval.beforeCount >= 2);

    const failedTracker: FixTrackerRecord = {
      id: "FIX-TEST-FAIL",
      groupId: examGroup.id,
      groupTitle: examGroup.title,
      actionTitle: "Earlier gateway patch",
      markedDoneAt: "2026-10-01T00:00:00.000Z",
    };
    const failEval = evaluateFixTracker(
      failedTracker,
      DEMO_COMPLAINTS,
      groups,
      new Date("2026-12-01T00:00:00.000Z").getTime()
    );
    assert.equal(failEval.status, "failed");
    assert.equal(failEval.label, "Repeat detected after fix");
    assert.ok(failEval.afterCount > 0);
  });

  it("flags student distress phrases and computes escalation ladder tiers", () => {
    assert.equal(
      hasStudentDistressFlag(
        "I have no money left for late fine and deadline tomorrow is causing huge stress."
      ),
      true
    );
    assert.equal(
      hasStudentDistressFlag("The classroom projector bulb is dim in LH-204."),
      false
    );

    const refNow = new Date("2026-12-01T00:00:00.000Z").getTime();
    const tenDaysOldHigh: Complaint = {
      id: "C801",
      category: "Fees",
      description: "Fee receipt still not issued.",
      status: "Open",
      urgency: "High",
      createdAt: "2026-11-20T00:00:00.000Z",
    };
    const tier1 = getEscalationLadderInfo(tenDaysOldHigh, refNow);
    assert.equal(tier1?.targetRole, "Department Head");
    assert.equal(tier1?.badgeLabel, "Escalate to: Department Head");

    const twentyDaysOldHigh: Complaint = {
      ...tenDaysOldHigh,
      id: "C802",
      createdAt: "2026-11-10T00:00:00.000Z",
    };
    const tier2 = getEscalationLadderInfo(twentyDaysOldHigh, refNow);
    assert.equal(tier2?.targetRole, "Grievance Coordinator");
    assert.equal(tier2?.badgeLabel, "Escalate to: Grievance Coordinator");
  });

  it("builds hypothesis linked-problems chains, 12-month spike calendar, 4-step playbooks, and unified search", () => {
    const chain = buildLinkedProblemsChain({
      kind: "complaint",
      complaint: DEMO_COMPLAINTS[1], // C102 fee gateway -> receipt -> hall ticket
    });
    assert.ok(chain);
    assert.equal(chain.isHypothesis, true);
    assert.ok(chain.steps.length >= 3);

    const calendar = computeSeasonalSpikeCalendar(DEMO_COMPLAINTS);
    assert.equal(calendar.length, 12);
    assert.ok(calendar.some((m) => m.isBusyPeriod));

    for (const cat of COMPLAINT_CATEGORIES) {
      const pb = getPlaybookForCategory(cat);
      assert.equal(pb.steps.length, 4);
      assert.deepEqual(
        pb.steps.map((s) => s.phase),
        ["Verify", "Fix", "Inform student", "Prevent"]
      );
    }

    const groups = groupSimilarComplaints(DEMO_COMPLAINTS);
    const searchWifi = searchComplaintsAndGroups("Wi-Fi", DEMO_COMPLAINTS, groups);
    assert.ok(searchWifi.matchingComplaints.length > 0);
    assert.ok(searchWifi.matchingGroups.length > 0);

    const rcBreakdown = computeRootCauseTypeBreakdown(DEMO_COMPLAINTS);
    assert.ok(rcBreakdown.totalHypotheses > 0);
    assert.equal(rcBreakdown.counts.length, 4);

    const boardItems = buildAnonymizedPublicBoardItems(DEMO_COMPLAINTS);
    assert.ok(boardItems.length > 0);
    for (const item of boardItems) {
      assert.notEqual(item.category, "Safety & Security");
    }
  });
});
