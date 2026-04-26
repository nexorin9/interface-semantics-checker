/**
 * String Similarity Engine
 * Provides Levenshtein distance calculation and field name matching utilities
 */

import type { AliasMap, FieldDefinition } from '../types/index.js';

export interface MatchResult {
  field: FieldDefinition;
  similarity: number;
  matchType: 'EXACT' | 'SIMILAR' | 'AMBIGUOUS' | 'NONE';
  reason: string;
}

/**
 * Calculate Levenshtein (edit) distance between two strings
 * This counts the minimum number of single-character edits needed
 * to change one string into another
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;

  // Create a matrix to store distances
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0)
  );

  // Initialize base cases
  // If the first string is empty, the cost is the length of the second string
  for (let i = 0; i <= m; i++) {
    dp[i][0] = i;
  }
  // If the second string is empty, the cost is the length of the first string
  for (let j = 0; j <= n; j++) {
    dp[0][j] = j;
  }

  // Fill in the rest of the matrix
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        // Characters match, no additional cost
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        // Characters don't match, take minimum of:
        // 1. Substitution (cost 1)
        // 2. Insertion (cost 1)
        // 3. Deletion (cost 1)
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j - 1], // substitution
          dp[i][j - 1],     // insertion
          dp[i - 1][j]      // deletion
        );
      }
    }
  }

  return dp[m][n];
}

/**
 * Calculate normalized similarity score between two strings
 * Returns a value between 0 (completely different) and 1 (identical)
 * Using the formula: 1 - (distance / maxLength)
 */
export function normalizedSimilarity(s1: string, s2: string): number {
  if (s1 === s2) return 1.0;
  if (s1.length === 0 && s2.length === 0) return 1.0;

  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;

  const distance = levenshteinDistance(s1, s2);
  return 1 - distance / maxLen;
}

/**
 * Normalize a field name for comparison
 * - Converts to lowercase
 * - Removes underscores, spaces, and hyphens
 * - Handles both English and Chinese characters
 */
export function normalizeFieldName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[_\s-]/g, '') // Remove underscores, spaces, hyphens
    .replace(/[（）【】『』「」]/g, '') // Remove Chinese brackets
    .trim();
}

/**
 * Match a field name against an alias map
 * Returns the matched name (either canonical or alias) if found, plus the canonical key
 */
export function matchWithAlias(
  name: string,
  aliasMap: AliasMap
): { matched: string; canonical: string } | null {
  const normalized = normalizeFieldName(name);

  for (const [canonical, aliases] of Object.entries(aliasMap)) {
    // Check if the normalized name matches the canonical form
    if (normalizeFieldName(canonical) === normalized) {
      return { matched: canonical, canonical };
    }
    // Check if it matches any of the aliases
    for (const alias of aliases) {
      if (normalizeFieldName(alias) === normalized) {
        return { matched: alias, canonical };
      }
    }
  }

  return null;
}

/**
 * Find the canonical group for a field name
 * Returns all equivalent names (canonical + all aliases)
 */
export function getAliasGroup(
  name: string,
  aliasMap: AliasMap
): string[] | null {
  const match = matchWithAlias(name, aliasMap);
  if (!match) {
    return null;
  }
  const aliases = aliasMap[match.canonical] || [];
  return [match.canonical, ...aliases];
}

/**
 * Find the best matching field from a list of candidates
 * Returns the best match above the threshold
 */
export function bestMatchScore(
  name: string,
  candidates: FieldDefinition[],
  threshold: number = 0.75
): MatchResult | null {
  if (candidates.length === 0) {
    return null;
  }

  const normalizedName = normalizeFieldName(name);
  let bestMatch: MatchResult | null = null;
  let bestSimilarity = 0;

  for (const candidate of candidates) {
    const candidateName = normalizeFieldName(candidate.name);
    const similarity = normalizedSimilarity(normalizedName, candidateName);

    if (similarity > bestSimilarity) {
      bestSimilarity = similarity;
    }

    // Only consider matches above threshold
    if (similarity >= threshold) {
      if (!bestMatch || similarity > bestMatch.similarity) {
        let matchType: 'EXACT' | 'SIMILAR' | 'AMBIGUOUS' = 'SIMILAR';
        let reason = `Similar name match: ${name} vs ${candidate.name}`;

        if (similarity === 1.0) {
          matchType = 'EXACT';
          reason = `Exact match: ${name}`;
        } else if (similarity >= 0.9) {
          matchType = 'SIMILAR';
          reason = `High similarity: ${name} vs ${candidate.name} (${(similarity * 100).toFixed(1)}%)`;
        } else {
          matchType = 'AMBIGUOUS';
          reason = `Ambiguous match: ${name} vs ${candidate.name} (${(similarity * 100).toFixed(1)}%)`;
        }

        bestMatch = {
          field: candidate,
          similarity,
          matchType,
          reason,
        };
      }
    }
  }

  return bestMatch;
}

/**
 * StringSimilarity class for field name matching
 * Provides a higher-level API for similarity operations
 */
export class StringSimilarity {
  private aliasMap: AliasMap;
  private similarityThreshold: number;
  private ambiguousThreshold: number;

  constructor(
    aliasMap: AliasMap = {},
    similarityThreshold: number = 0.75,
    ambiguousThreshold: number = 0.6
  ) {
    this.aliasMap = aliasMap;
    this.similarityThreshold = similarityThreshold;
    this.ambiguousThreshold = ambiguousThreshold;
  }

  /**
   * Calculate similarity between two field names
   */
  calculateSimilarity(name1: string, name2: string): number {
    const n1 = normalizeFieldName(name1);
    const n2 = normalizeFieldName(name2);
    return normalizedSimilarity(n1, n2);
  }

  /**
   * Find best match for a field name in a candidate list
   */
  findBestMatch(
    fieldName: string,
    candidates: FieldDefinition[]
  ): MatchResult | null {
    // First try alias matching
    const aliasMatch = matchWithAlias(fieldName, this.aliasMap);
    if (aliasMatch) {
      const matchedCandidate = candidates.find(
        (c) => normalizeFieldName(c.name) === normalizeFieldName(aliasMatch.matched)
      );
      if (matchedCandidate) {
        return {
          field: matchedCandidate,
          similarity: 1.0,
          matchType: 'EXACT',
          reason: `Matched via alias: ${fieldName} -> ${aliasMatch.matched}`,
        };
      }
    }

    // Then try best match with similarity (use similarityThreshold as minimum)
    return bestMatchScore(fieldName, candidates, this.similarityThreshold);
  }

  /**
   * Match all fields from source to target
   */
  matchFields(
    sourceFields: FieldDefinition[],
    targetFields: FieldDefinition[]
  ): Map<FieldDefinition, MatchResult | null> {
    const results = new Map<FieldDefinition, MatchResult | null>();

    for (const sourceField of sourceFields) {
      results.set(
        sourceField,
        this.findBestMatch(sourceField.name, targetFields)
      );
    }

    return results;
  }

  /**
   * Get all potential matches above the threshold
   */
  getAllMatches(
    sourceField: FieldDefinition,
    targetFields: FieldDefinition[]
  ): MatchResult[] {
    const matches: MatchResult[] = [];
    const normalizedSource = normalizeFieldName(sourceField.name);

    for (const targetField of targetFields) {
      const normalizedTarget = normalizeFieldName(targetField.name);
      const similarity = normalizedSimilarity(normalizedSource, normalizedTarget);

      if (similarity >= this.ambiguousThreshold) {
        let matchType: 'EXACT' | 'SIMILAR' | 'AMBIGUOUS' = 'AMBIGUOUS';
        if (similarity === 1.0) {
          matchType = 'EXACT';
        } else if (similarity >= 0.9) {
          matchType = 'SIMILAR';
        }

        matches.push({
          field: targetField,
          similarity,
          matchType,
          reason: `${sourceField.name} -> ${targetField.name} (${(similarity * 100).toFixed(1)}%)`,
        });
      }
    }

    // Sort by similarity descending
    matches.sort((a, b) => b.similarity - a.similarity);
    return matches;
  }

  /**
   * Update the alias map
   */
  setAliasMap(aliasMap: AliasMap): void {
    this.aliasMap = aliasMap;
  }

  /**
   * Update similarity thresholds
   */
  setThresholds(similarityThreshold: number, ambiguousThreshold: number): void {
    this.similarityThreshold = similarityThreshold;
    this.ambiguousThreshold = ambiguousThreshold;
  }
}

export default StringSimilarity;