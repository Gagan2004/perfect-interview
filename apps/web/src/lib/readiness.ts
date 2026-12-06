import type { KitBuilderMeta, KitData } from "@/lib/types";

export interface WeakSpotItem {
  reqId: string;
  text: string;
  priority: "must" | "nice";
  reason: string;
  riskScore: number;
}

export function computeKitReadiness(
  kit: KitData,
  meta: KitBuilderMeta | null
): { readinessScore: number; weakSpots: WeakSpotItem[] } {
  const uncoveredSet = new Set(kit.coverage.uncovered_requirement_ids);
  const weakSpots: WeakSpotItem[] = [];

  let totalWeight = 0;
  let earnedWeight = 0;

  for (const req of kit.role.requirements) {
    const weight = req.priority === "must" ? 2 : 1;
    totalWeight += weight;

    const linkedCards = kit.flashcards.filter((f) =>
      f.requirement_ids.includes(req.id)
    );
    const isUncovered = uncoveredSet.has(req.id);

    if (isUncovered) {
      weakSpots.push({
        reqId: req.id,
        text: req.text,
        priority: req.priority,
        reason: "No question covers this requirement yet",
        riskScore: req.priority === "must" ? 100 : 60,
      });
      continue;
    }

    if (linkedCards.length === 0) {
      earnedWeight += weight * 0.5;
      continue;
    }

    let cardScoreSum = 0;
    let unpracticed = 0;
    let lowConfidence = 0;

    for (const card of linkedCards) {
      const entry = meta?.practice?.[card.id];
      if (!entry) {
        unpracticed++;
        cardScoreSum += 0.25;
      } else if (entry.confidence === 1) {
        lowConfidence++;
        cardScoreSum += 0.35;
      } else if (entry.confidence === 2) {
        cardScoreSum += 0.7;
      } else {
        cardScoreSum += 1.0;
      }
    }

    const avg = cardScoreSum / linkedCards.length;
    earnedWeight += weight * avg;

    if (lowConfidence > 0) {
      weakSpots.push({
        reqId: req.id,
        text: req.text,
        priority: req.priority,
        reason: `${lowConfidence} flashcard(s) marked Needs Work`,
        riskScore: req.priority === "must" ? 90 : 50,
      });
    } else if (unpracticed === linkedCards.length) {
      weakSpots.push({
        reqId: req.id,
        text: req.text,
        priority: req.priority,
        reason: "Not yet practiced in Flashcards",
        riskScore: req.priority === "must" ? 70 : 35,
      });
    }

    const linkedQIds = kit.questions
      .filter((q) => q.requirement_ids.includes(req.id))
      .map((q) => q.id);
    const lowMock = linkedQIds.some((qId) => {
      const latest = meta?.mockAttempts?.[qId]?.[0];
      return latest && latest.score <= 2;
    });
    if (lowMock && !weakSpots.some((w) => w.reqId === req.id)) {
      weakSpots.push({
        reqId: req.id,
        text: req.text,
        priority: req.priority,
        reason: "Mock Coach answer scored 2/5 or lower",
        riskScore: req.priority === "must" ? 95 : 55,
      });
    }

    if (req.kind === "behavioural" && req.priority === "must") {
      const hasStory = (meta?.storyBank ?? []).some((s) =>
        s.requirement_ids.includes(req.id)
      );
      if (!hasStory && !weakSpots.some((w) => w.reqId === req.id)) {
        weakSpots.push({
          reqId: req.id,
          text: req.text,
          priority: req.priority,
          reason: "No STAR story mapped in Story Bank yet",
          riskScore: 65,
        });
      }
    }
  }

  const readinessScore =
    totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;

  weakSpots.sort((a, b) => b.riskScore - a.riskScore);
  return { readinessScore, weakSpots };
}
