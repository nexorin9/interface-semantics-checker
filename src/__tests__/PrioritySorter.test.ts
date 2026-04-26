/**
 * PrioritySorter Tests
 */

import { describe, it, expect } from 'vitest';
import { PrioritySorter } from '../core/PrioritySorter.js';
import type { Discrepancy, FieldDefinition, TypeDescriptor } from '../types/index.js';

// Helper to create mock discrepancies
function createMockDiscrepancy(overrides: Partial<Discrepancy> = {}): Discrepancy {
  const defaultField: FieldDefinition = {
    name: 'testField',
    type: { primitiveType: 'string', isArray: false } as TypeDescriptor,
    description: 'Test field',
  };

  const defaultDiscrepancy: Discrepancy = {
    field1: defaultField,
    field2: { ...defaultField, name: 'testField2' },
    discrepancyType: 'NAME_MISMATCH',
    severity: 'WARNING',
    description: 'Test discrepancy',
    affectedInterfaces: ['HIS', 'LIS'],
    ...overrides,
  };

  return defaultDiscrepancy;
}

describe('PrioritySorter', () => {
  const sorter = new PrioritySorter();

  describe('calculateImpactScore', () => {
    it('should calculate higher impact for ERROR severity', () => {
      const errorDiscrepancy = createMockDiscrepancy({ severity: 'ERROR' });
      const warningDiscrepancy = createMockDiscrepancy({ severity: 'WARNING' });

      const errorScore = sorter.calculateImpactScore(errorDiscrepancy);
      const warningScore = sorter.calculateImpactScore(warningDiscrepancy);

      expect(errorScore).toBeGreaterThan(warningScore);
    });

    it('should calculate higher impact for more affected interfaces', () => {
      const singleAffected = createMockDiscrepancy({
        affectedInterfaces: ['HIS'],
      });
      const multiAffected = createMockDiscrepancy({
        affectedInterfaces: ['HIS', 'LIS', 'PACS'],
      });

      const singleScore = sorter.calculateImpactScore(singleAffected);
      const multiScore = sorter.calculateImpactScore(multiAffected);

      expect(multiScore).toBeGreaterThan(singleScore);
    });

    it('should apply type-specific multipliers', () => {
      const typeMismatch = createMockDiscrepancy({ discrepancyType: 'TYPE_MISMATCH' });
      const nameMismatch = createMockDiscrepancy({ discrepancyType: 'NAME_MISMATCH' });

      const typeScore = sorter.calculateImpactScore(typeMismatch);
      const nameScore = sorter.calculateImpactScore(nameMismatch);

      // Type mismatches should have higher multiplier
      expect(typeScore).toBeGreaterThan(nameScore);
    });
  });

  describe('calculateFixEffort', () => {
    it('should return lower effort for NAME_MISMATCH (field rename)', () => {
      const discrepancy = createMockDiscrepancy({ discrepancyType: 'NAME_MISMATCH' });
      const effort = sorter.calculateFixEffort(discrepancy);

      expect(effort).toBeLessThanOrEqual(3);
    });

    it('should return higher effort for ENUM_MISMATCH (enum refactoring)', () => {
      const discrepancy = createMockDiscrepancy({ discrepancyType: 'ENUM_MISMATCH' });
      const effort = sorter.calculateFixEffort(discrepancy);

      expect(effort).toBeGreaterThanOrEqual(4);
    });

    it('should scale with severity', () => {
      const errorDiscrepancy = createMockDiscrepancy({
        discrepancyType: 'NAME_MISMATCH',
        severity: 'ERROR',
      });
      const suggestionDiscrepancy = createMockDiscrepancy({
        discrepancyType: 'NAME_MISMATCH',
        severity: 'SUGGESTION',
      });

      const errorEffort = sorter.calculateFixEffort(errorDiscrepancy);
      const suggestionEffort = sorter.calculateFixEffort(suggestionDiscrepancy);

      expect(errorEffort).toBeGreaterThan(suggestionEffort);
    });

    it('should clamp effort to 1-10 range', () => {
      const discrepancy = createMockDiscrepancy({
        discrepancyType: 'ENUM_MISMATCH',
        severity: 'ERROR',
        affectedInterfaces: ['A', 'B', 'C', 'D', 'E'],
      });

      const effort = sorter.calculateFixEffort(discrepancy);
      expect(effort).toBeGreaterThanOrEqual(1);
      expect(effort).toBeLessThanOrEqual(10);
    });
  });

  describe('sortByPriority', () => {
    it('should sort discrepancies by priority score (impact/effort ratio)', () => {
      const lowPriority = createMockDiscrepancy({
        severity: 'SUGGESTION',
        discrepancyType: 'DESCRIPTION_MISMATCH',
      });
      const highPriority = createMockDiscrepancy({
        severity: 'ERROR',
        discrepancyType: 'TYPE_MISMATCH',
        affectedInterfaces: ['HIS', 'LIS', 'PACS'],
      });

      const sorted = sorter.sortByPriority([lowPriority, highPriority]);

      expect(sorted[0].discrepancy).toBe(highPriority);
      expect(sorted[1].discrepancy).toBe(lowPriority);
    });

    it('should assign sequential priority numbers', () => {
      const discrepancies = [
        createMockDiscrepancy({ severity: 'SUGGESTION' }),
        createMockDiscrepancy({ severity: 'WARNING' }),
        createMockDiscrepancy({ severity: 'ERROR' }),
      ];

      const sorted = sorter.sortByPriority(discrepancies);

      expect(sorted[0].priority).toBe(1);
      expect(sorted[1].priority).toBe(2);
      expect(sorted[2].priority).toBe(3);
    });

    it('should include impactScore and fixEffort in result', () => {
      const discrepancies = [createMockDiscrepancy()];
      const sorted = sorter.sortByPriority(discrepancies);

      expect(sorted[0].impactScore).toBeDefined();
      expect(sorted[0].fixEffort).toBeDefined();
      expect(typeof sorted[0].impactScore).toBe('number');
      expect(typeof sorted[0].fixEffort).toBe('number');
    });
  });

  describe('groupByType', () => {
    it('should group discrepancies by type', () => {
      const discrepancies = [
        createMockDiscrepancy({ discrepancyType: 'NAME_MISMATCH' }),
        createMockDiscrepancy({ discrepancyType: 'TYPE_MISMATCH' }),
        createMockDiscrepancy({ discrepancyType: 'NAME_MISMATCH' }),
      ];

      const groups = sorter.groupByType(discrepancies);

      expect(groups.get('NAME_MISMATCH')?.length).toBe(2);
      expect(groups.get('TYPE_MISMATCH')?.length).toBe(1);
    });
  });

  describe('groupBySeverity', () => {
    it('should group discrepancies by severity', () => {
      const discrepancies = [
        createMockDiscrepancy({ severity: 'ERROR' }),
        createMockDiscrepancy({ severity: 'WARNING' }),
        createMockDiscrepancy({ severity: 'ERROR' }),
      ];

      const groups = sorter.groupBySeverity(discrepancies);

      expect(groups.get('ERROR')?.length).toBe(2);
      expect(groups.get('WARNING')?.length).toBe(1);
    });

    it('should return groups in severity order (ERROR, WARNING, SUGGESTION)', () => {
      const discrepancies = [
        createMockDiscrepancy({ severity: 'SUGGESTION' }),
        createMockDiscrepancy({ severity: 'ERROR' }),
        createMockDiscrepancy({ severity: 'WARNING' }),
      ];

      const groups = sorter.groupBySeverity(discrepancies);
      const keys = Array.from(groups.keys());

      expect(keys[0]).toBe('ERROR');
      expect(keys[1]).toBe('WARNING');
      expect(keys[2]).toBe('SUGGESTION');
    });
  });

  describe('generatePriorityReport', () => {
    it('should generate a complete priority report', () => {
      const discrepancies = [
        createMockDiscrepancy({ severity: 'ERROR', discrepancyType: 'TYPE_MISMATCH' }),
        createMockDiscrepancy({ severity: 'WARNING', discrepancyType: 'NAME_MISMATCH' }),
        createMockDiscrepancy({ severity: 'SUGGESTION', discrepancyType: 'DESCRIPTION_MISMATCH' }),
      ];

      const report = sorter.generatePriorityReport(discrepancies);

      expect(report.priorityScores).toHaveLength(3);
      expect(report.byType).toBeDefined();
      expect(report.bySeverity).toBeDefined();
      expect(report.totalEstimatedEffort).toBeGreaterThan(0);
      expect(report.generatedAt).toBeDefined();
    });

    it('should calculate total estimated effort', () => {
      const discrepancies = [
        createMockDiscrepancy({ discrepancyType: 'NAME_MISMATCH' }),
        createMockDiscrepancy({ discrepancyType: 'ENUM_MISMATCH' }),
      ];

      const report = sorter.generatePriorityReport(discrepancies);

      // ENUM_MISMATCH has higher base effort
      expect(report.totalEstimatedEffort).toBeGreaterThan(0);
    });

    it('should include correct severity counts', () => {
      const discrepancies = [
        createMockDiscrepancy({ severity: 'ERROR' }),
        createMockDiscrepancy({ severity: 'WARNING' }),
        createMockDiscrepancy({ severity: 'WARNING' }),
      ];

      const report = sorter.generatePriorityReport(discrepancies);

      expect(report.bySeverity.ERROR).toBe(1);
      expect(report.bySeverity.WARNING).toBe(2);
      expect(report.bySeverity.SUGGESTION).toBe(0);
    });
  });

  describe('getRecommendedFixOrder', () => {
    it('should return array of discrepancy identifiers', () => {
      const discrepancies = [
        createMockDiscrepancy({ field1: { name: 'fieldA', type: { primitiveType: 'string', isArray: false } as TypeDescriptor } }),
        createMockDiscrepancy({ field1: { name: 'fieldB', type: { primitiveType: 'string', isArray: false } as TypeDescriptor } }),
      ];

      const order = sorter.getRecommendedFixOrder(discrepancies);

      expect(order).toHaveLength(2);
      expect(order[0]).toContain('fieldA');
      expect(order[1]).toContain('fieldB');
    });
  });

  describe('edge cases', () => {
    it('should handle empty discrepancy array', () => {
      const sorted = sorter.sortByPriority([]);
      expect(sorted).toHaveLength(0);

      const report = sorter.generatePriorityReport([]);
      expect(report.priorityScores).toHaveLength(0);
    });

    it('should handle discrepancies with no affected interfaces', () => {
      const discrepancy = createMockDiscrepancy({
        affectedInterfaces: [],
      });

      const score = sorter.calculateImpactScore(discrepancy);
      expect(score).toBeGreaterThan(0);
    });
  });
});
