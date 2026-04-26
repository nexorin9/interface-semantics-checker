/**
 * Core module index
 * Exports all core similarity and comparison functionality
 */

export {
  StringSimilarity,
  type MatchResult,
  levenshteinDistance,
  normalizedSimilarity,
  normalizeFieldName,
  matchWithAlias,
  getAliasGroup,
  bestMatchScore,
} from './StringSimilarity.js';

export {
  ComparisonEngine,
  type ComparisonOptions,
} from './ComparisonEngine.js';

export {
  ImpactAnalyzer,
  type Relationship,
  type RelationshipType,
  inferRelationships,
  detectImpactChains,
  assessRiskLevel,
  getAffectedDownstream,
  generateRemediationHint,
} from './ImpactAnalyzer.js';

export {
  PrioritySorter,
  SEVERITY_WEIGHTS,
  FIX_EFFORT_BY_TYPE,
} from './PrioritySorter.js';

// Re-export types from types module
export type { PriorityScore, PriorityReport } from '../types/index.js';
