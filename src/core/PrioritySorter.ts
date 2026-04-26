/**
 * Priority Sorter
 * Ranks and groups discrepancies by impact and fix effort
 */

import type {
  Discrepancy,
  DiscrepancyType,
  Severity,
  PriorityScore,
  PriorityReport,
} from '../types/index.js';

/**
 * Severity weight for impact calculation
 */
const SEVERITY_WEIGHTS: Record<Severity, number> = {
  ERROR: 10,
  WARNING: 5,
  SUGGESTION: 1,
};

/**
 * Fix effort estimates by discrepancy type
 */
const FIX_EFFORT_BY_TYPE: Partial<Record<DiscrepancyType, number>> = {
  NAME_MISMATCH: 1,        // Field rename is relatively easy
  TYPE_MISMATCH: 3,        // Type conversion requires code changes
  ENUM_MISMATCH: 5,        // Enum refactoring is complex
  SEMANTIC_MISMATCH: 2,    // Adding alias mapping is moderate
  CONSTRAINT_MISMATCH: 2,  // Constraint changes are moderate
  DESCRIPTION_MISMATCH: 1, // Documentation update is easy
};

/**
 * PrioritySorter - ranks discrepancies by priority
 */
export class PrioritySorter {
  /**
   * Calculate impact score based on affected interfaces count and severity
   * Formula: severity_weight × affected_interfaces_count × type_multiplier
   */
  calculateImpactScore(discrepancy: Discrepancy): number {
    const severityWeight = SEVERITY_WEIGHTS[discrepancy.severity];
    const affectedCount = discrepancy.affectedInterfaces.length || 1;

    // Type-specific multiplier
    const typeMultiplier = this.getTypeMultiplier(discrepancy.discrepancyType);

    return severityWeight * affectedCount * typeMultiplier;
  }

  /**
   * Get type-specific multiplier for impact calculation
   */
  private getTypeMultiplier(type: DiscrepancyType): number {
    switch (type) {
      case 'TYPE_MISMATCH':
        return 2.0; // Type mismatches have wider impact
      case 'ENUM_MISMATCH':
        return 1.5; // Enum issues affect data validity
      case 'NAME_MISMATCH':
        return 1.2; // Name mismatches can cause integration issues
      case 'SEMANTIC_MISMATCH':
        return 1.0; // Semantic mismatches are informational
      case 'CONSTRAINT_MISMATCH':
        return 1.3; // Constraint issues affect validation
      case 'DESCRIPTION_MISMATCH':
        return 0.8; // Description issues are minor
      default:
        return 1.0;
    }
  }

  /**
   * Calculate fix effort estimate (1-10 scale)
   * Higher number = more difficult to fix
   */
  calculateFixEffort(discrepancy: Discrepancy): number {
    // Base effort by type
    const baseEffort = FIX_EFFORT_BY_TYPE[discrepancy.discrepancyType] || 3;

    // Adjust based on severity
    let severityMultiplier = 1.0;
    if (discrepancy.severity === 'ERROR') {
      severityMultiplier = 1.5; // Errors require more thorough fixes
    } else if (discrepancy.severity === 'WARNING') {
      severityMultiplier = 1.2;
    }

    // Adjust based on number of affected interfaces
    const affectedMultiplier = Math.max(1, (discrepancy.affectedInterfaces.length || 1) * 0.2);

    const effort = baseEffort * severityMultiplier * affectedMultiplier;

    // Clamp to 1-10 range
    return Math.min(10, Math.max(1, Math.round(effort)));
  }

  /**
   * Calculate priority score combining impact and fix effort
   * Higher score = higher priority
   * Formula: impactScore / log(fixEffort + 1)
   */
  calculatePriorityScore(discrepancy: Discrepancy): number {
    const impactScore = this.calculateImpactScore(discrepancy);
    const fixEffort = this.calculateFixEffort(discrepancy);

    // Priority = impact / log(fixEffort + 1)
    // Lower fix effort = higher priority for same impact
    const priorityScore = impactScore / Math.log(fixEffort + 1);

    return Math.round(priorityScore * 100) / 100;
  }

  /**
   * Sort discrepancies by priority (highest first)
   */
  sortByPriority(discrepancies: Discrepancy[]): PriorityScore[] {
    const scored = discrepancies.map((discrepancy) => {
      const impactScore = this.calculateImpactScore(discrepancy);
      const fixEffort = this.calculateFixEffort(discrepancy);

      return {
        discrepancy,
        impactScore,
        fixEffort,
        priority: 0, // Will be set after sorting
      };
    });

    // Sort by priority score descending
    scored.sort((a, b) => {
      const scoreA = a.impactScore / Math.log(a.fixEffort + 1);
      const scoreB = b.impactScore / Math.log(b.fixEffort + 1);
      return scoreB - scoreA;
    });

    // Assign priority ranks
    scored.forEach((item, index) => {
      item.priority = index + 1;
    });

    return scored;
  }

  /**
   * Group discrepancies by type
   */
  groupByType(discrepancies: Discrepancy[]): Map<DiscrepancyType, Discrepancy[]> {
    const groups = new Map<DiscrepancyType, Discrepancy[]>();

    for (const discrepancy of discrepancies) {
      const type = discrepancy.discrepancyType;
      const existing = groups.get(type) || [];
      existing.push(discrepancy);
      groups.set(type, existing);
    }

    return groups;
  }

  /**
   * Group discrepancies by severity
   */
  groupBySeverity(discrepancies: Discrepancy[]): Map<Severity, Discrepancy[]> {
    const groups = new Map<Severity, Discrepancy[]>();

    for (const discrepancy of discrepancies) {
      const severity = discrepancy.severity;
      const existing = groups.get(severity) || [];
      existing.push(discrepancy);
      groups.set(severity, existing);
    }

    // Sort by severity order (ERROR > WARNING > SUGGESTION)
    const sortedGroups = new Map<Severity, Discrepancy[]>();
    const severityOrder: Severity[] = ['ERROR', 'WARNING', 'SUGGESTION'];

    for (const sev of severityOrder) {
      if (groups.has(sev)) {
        sortedGroups.set(sev, groups.get(sev)!);
      }
    }

    return sortedGroups;
  }

  /**
   * Generate a comprehensive priority report
   */
  generatePriorityReport(discrepancies: Discrepancy[]): PriorityReport {
    const priorityScores = this.sortByPriority(discrepancies);
    const byType = this.groupByType(discrepancies);
    const bySeverity = this.groupBySeverity(discrepancies);

    // Calculate summary statistics
    const totalEstimatedEffort = priorityScores.reduce(
      (sum, ps) => sum + ps.discrepancy.discrepancyType === 'NAME_MISMATCH' ? ps.fixEffort : ps.fixEffort * 1.5,
      0
    );

    // Build type summary
    const typeSummary: Record<string, { count: number; avgPriority: number }> = {};
    byType.forEach((items, type) => {
      const avgPriority = items.reduce((sum, d) => {
        const ps = priorityScores.find((p) => p.discrepancy === d);
        return sum + (ps?.priority || 0);
      }, 0) / items.length;

      typeSummary[type] = {
        count: items.length,
        avgPriority: Math.round(avgPriority * 100) / 100,
      };
    });

    // Build severity summary
    const severitySummary: Record<Severity, number> = {
      ERROR: (bySeverity.get('ERROR') || []).length,
      WARNING: (bySeverity.get('WARNING') || []).length,
      SUGGESTION: (bySeverity.get('SUGGESTION') || []).length,
    };

    return {
      priorityScores,
      byType: typeSummary,
      bySeverity: severitySummary,
      totalEstimatedEffort: Math.round(totalEstimatedEffort),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Get recommended fix order (array of discrepancy IDs in priority order)
   */
  getRecommendedFixOrder(discrepancies: Discrepancy[]): string[] {
    const priorityScores = this.sortByPriority(discrepancies);

    return priorityScores.map((ps) => {
      const d = ps.discrepancy;
      return `${d.field1.name}:${d.field2.name}:${d.discrepancyType}`;
    });
  }
}

/**
 * Module exports
 */
export {
  PrioritySorter as default,
  SEVERITY_WEIGHTS,
  FIX_EFFORT_BY_TYPE,
};
