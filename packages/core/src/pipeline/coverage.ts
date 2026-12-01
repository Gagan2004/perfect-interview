import type { Question, Requirement } from "../schemas/kit.js";

export interface CoverageAnalysis {
  coveredRequirementIds: string[];
  uncoveredRequirementIds: string[];
  uncoveredMustIds: string[];
  uncoveredNiceIds: string[];
  coverageRatio: number;
  mustCoverageRatio: number;
}

/**
 * Deterministically checks which extracted job requirements are covered by at least
 * one generated question. Never delegated to an LLM.
 */
export function analyzeCoverage(
  requirements: Requirement[],
  questions: Question[]
): CoverageAnalysis {
  const validReqIds = new Set(requirements.map((r) => r.id));
  const coveredSet = new Set<string>();

  for (const q of questions) {
    for (const rId of q.requirement_ids) {
      if (validReqIds.has(rId)) {
        coveredSet.add(rId);
      }
    }
  }

  const coveredRequirementIds: string[] = [];
  const uncoveredRequirementIds: string[] = [];
  const uncoveredMustIds: string[] = [];
  const uncoveredNiceIds: string[] = [];
  let mustTotal = 0;
  let mustCovered = 0;

  for (const req of requirements) {
    if (req.priority === "must") mustTotal++;
    if (coveredSet.has(req.id)) {
      coveredRequirementIds.push(req.id);
      if (req.priority === "must") mustCovered++;
    } else {
      uncoveredRequirementIds.push(req.id);
      if (req.priority === "must") uncoveredMustIds.push(req.id);
      else uncoveredNiceIds.push(req.id);
    }
  }

  const total = requirements.length;
  return {
    coveredRequirementIds,
    uncoveredRequirementIds,
    uncoveredMustIds,
    uncoveredNiceIds,
    coverageRatio: total === 0 ? 1 : coveredRequirementIds.length / total,
    mustCoverageRatio: mustTotal === 0 ? 1 : mustCovered / mustTotal,
  };
}
