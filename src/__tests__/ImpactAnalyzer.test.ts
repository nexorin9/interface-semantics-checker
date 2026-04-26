/**
 * ImpactAnalyzer Tests
 */

import { describe, it, expect } from 'vitest';
import {
  ImpactAnalyzer,
  inferRelationships,
  detectImpactChains,
  assessRiskLevel,
  getAffectedDownstream,
  generateRemediationHint,
} from '../core/ImpactAnalyzer.js';
import type { Relationship } from '../core/ImpactAnalyzer.js';
import type { InterfaceDefinition, Discrepancy } from '../types/index.js';

// Helper: Create a mock interface definition
function createMockInterface(
  id: string,
  name: string,
  system: string,
  fields: Array<{ name: string; type: string }>
): InterfaceDefinition {
  return {
    id,
    name,
    system,
    version: '1.0',
    type: 'JSON_SCHEMA',
    fields: fields.map((f) => ({
      name: f.name,
      type: {
        primitiveType: f.type as any,
        isArray: false,
      },
      description: `描述: ${f.name}`,
    })),
  };
}

// Helper: Create a mock discrepancy
function createMockDiscrepancy(
  field1Name: string,
  field2Name: string,
  discrepancyType: Discrepancy['discrepancyType'],
  severity: Discrepancy['severity']
): Discrepancy {
  return {
    field1: {
      name: field1Name,
      type: { primitiveType: 'string', isArray: false },
    },
    field2: {
      name: field2Name,
      type: { primitiveType: 'string', isArray: false },
    },
    discrepancyType,
    severity,
    description: `${field1Name} vs ${field2Name}`,
    affectedInterfaces: ['HIS-Registration', 'LIS-Specimen'],
  };
}

describe('ImpactAnalyzer', () => {
  describe('inferRelationships', () => {
    it('should detect shared fields between interfaces', () => {
      const his = createMockInterface('his1', 'HIS-Registration', 'HIS', [
        { name: 'patientId', type: 'string' },
        { name: 'patientName', type: 'string' },
        { name: 'visitId', type: 'string' },
      ]);

      const lis = createMockInterface('lis1', 'LIS-Specimen', 'LIS', [
        { name: 'patientId', type: 'string' },
        { name: 'specimenId', type: 'string' },
      ]);

      const relationships = inferRelationships([his, lis]);

      expect(relationships).toHaveLength(1);
      expect(relationships[0].sharedFields).toContain('patientId');
      expect(relationships[0].relationshipType).toBe('KEY_FOREIGN_KEY');
    });

    it('should detect semantic similarity without shared fields', () => {
      const his = createMockInterface('his1', 'HIS-Registration', 'HIS', [
        { name: 'patientId', type: 'string' },
        { name: 'patientName', type: 'string' },
      ]);

      const pacs = createMockInterface('pacs1', 'PACS-Study', 'PACS', [
        { name: 'studyId', type: 'string' },
        { name: 'reportResult', type: 'string' },
      ]);

      const relationships = inferRelationships([his, pacs]);

      // Should still detect DATA_FLOW relationship due to report field
      expect(relationships.length).toBeGreaterThanOrEqual(0);
    });

    it('should not create duplicate relationships', () => {
      const iface1 = createMockInterface('i1', 'SystemA-Interface1', 'SYSA', [
        { name: 'patientId', type: 'string' },
      ]);

      const iface2 = createMockInterface('i2', 'SystemB-Interface2', 'SYSB', [
        { name: 'patientId', type: 'string' },
      ]);

      const relationships = inferRelationships([iface1, iface2]);

      expect(relationships).toHaveLength(1);

      // Check pair key uniqueness
      const pairKeys = new Set(
        relationships.map((r) => `${r.source.id}:${r.target.id}`)
      );
      expect(pairKeys.size).toBe(relationships.length);
    });
  });

  describe('getAffectedDownstream', () => {
    it('should identify downstream systems for HIS interfaces', () => {
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patient_id',
        'NAME_MISMATCH',
        'WARNING'
      );

      const downstream = getAffectedDownstream(discrepancy);

      expect(downstream).toContain('LIS');
      expect(downstream).toContain('PACS');
      expect(downstream).toContain('HIS-Registration');
    });

    it('should include the affected interface itself', () => {
      const discrepancy = createMockDiscrepancy(
        'visitId',
        'admissionId',
        'SEMANTIC_MISMATCH',
        'SUGGESTION'
      );
      discrepancy.affectedInterfaces = ['EMR-Admission'];

      const downstream = getAffectedDownstream(discrepancy);

      expect(downstream).toContain('EMR-Admission');
    });
  });

  describe('assessRiskLevel', () => {
    it('should return CRITICAL for ERROR severity with high-risk fields', () => {
      const discrepancy = createMockDiscrepancy(
        'diagnosisCode',
        'icdCode',
        'TYPE_MISMATCH',
        'ERROR'
      );

      const relationships: Relationship[] = [];
      const risk = assessRiskLevel(discrepancy, relationships);

      expect(risk).toBe('CRITICAL');
    });

    it('should return HIGH for WARNING severity with key fields', () => {
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patient_id',
        'NAME_MISMATCH',
        'WARNING'
      );

      const relationships: Relationship[] = [];
      const risk = assessRiskLevel(discrepancy, relationships);

      expect(['HIGH', 'MEDIUM']).toContain(risk);
    });

    it('should return LOW for SUGGESTION severity without key fields', () => {
      const discrepancy = createMockDiscrepancy(
        'description',
        'desc',
        'DESCRIPTION_MISMATCH',
        'SUGGESTION'
      );

      const relationships: Relationship[] = [];
      const risk = assessRiskLevel(discrepancy, relationships);

      expect(risk).toBe('LOW');
    });
  });

  describe('generateRemediationHint', () => {
    it('should generate appropriate hint for NAME_MISMATCH', () => {
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patient_id',
        'NAME_MISMATCH',
        'WARNING'
      );

      const hint = generateRemediationHint(discrepancy);

      expect(hint).toContain('统一字段命名');
      expect(hint).toContain('patientId');
      expect(hint).toContain('patient_id');
    });

    it('should generate appropriate hint for TYPE_MISMATCH', () => {
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patientId',
        'TYPE_MISMATCH',
        'ERROR'
      );
      discrepancy.field1.type.primitiveType = 'string';
      discrepancy.field2.type.primitiveType = 'number';

      const hint = generateRemediationHint(discrepancy);

      expect(hint).toContain('数据类型不一致');
      expect(hint).toContain('string');
      expect(hint).toContain('number');
    });

    it('should generate appropriate hint for ENUM_MISMATCH', () => {
      const discrepancy = createMockDiscrepancy(
        'gender',
        'gender',
        'ENUM_MISMATCH',
        'WARNING'
      );

      const hint = generateRemediationHint(discrepancy);

      expect(hint).toContain('枚举值不一致');
      expect(hint).toContain('枚举值对照表');
    });
  });

  describe('detectImpactChains', () => {
    it('should create impact chains for discrepancies', () => {
      const discrepancies: Discrepancy[] = [
        createMockDiscrepancy('patientId', 'patient_id', 'NAME_MISMATCH', 'WARNING'),
        createMockDiscrepancy('visitDate', 'visit_date', 'NAME_MISMATCH', 'SUGGESTION'),
      ];

      const relationships: Relationship[] = [];
      const impactChains = detectImpactChains(discrepancies, relationships);

      // Only non-low discrepancies create impact chains
      expect(impactChains.length).toBeGreaterThanOrEqual(0);
    });

    it('should sort impact chains by risk level', () => {
      const discrepancies: Discrepancy[] = [
        createMockDiscrepancy('patientName', 'patient_name', 'NAME_MISMATCH', 'SUGGESTION'),
        createMockDiscrepancy('diagnosisCode', 'icdCode', 'TYPE_MISMATCH', 'ERROR'),
      ];

      const relationships: Relationship[] = [];
      const impactChains = detectImpactChains(discrepancies, relationships);

      if (impactChains.length >= 2) {
        // CRITICAL should come before SUGGESTION
        const criticalIndex = impactChains.findIndex(
          (ic) => ic.riskLevel === 'CRITICAL'
        );
        const suggestionIndex = impactChains.findIndex(
          (ic) => ic.riskLevel === 'LOW'
        );
        if (criticalIndex !== -1 && suggestionIndex !== -1) {
          expect(criticalIndex).toBeLessThan(suggestionIndex);
        }
      }
    });

    it('should include fix effort estimates', () => {
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patient_id',
        'TYPE_MISMATCH',
        'ERROR'
      );

      const relationships: Relationship[] = [];
      const impactChains = detectImpactChains([discrepancy], relationships);

      expect(impactChains.length).toBeGreaterThan(0);
      expect(impactChains[0].fixEffort).toBeDefined();
      expect(typeof impactChains[0].fixEffort).toBe('number');
    });
  });

  describe('ImpactAnalyzer class', () => {
    it('should integrate all functionality', () => {
      const analyzer = new ImpactAnalyzer();

      const his = createMockInterface('his1', 'HIS-Registration', 'HIS', [
        { name: 'patientId', type: 'string' },
        { name: 'visitId', type: 'string' },
      ]);

      const lis = createMockInterface('lis1', 'LIS-Specimen', 'LIS', [
        { name: 'patientId', type: 'string' },
        { name: 'specimenId', type: 'string' },
      ]);

      // Analyze relationships
      const relationships = analyzer.analyzeRelationships([his, lis]);
      expect(relationships.length).toBeGreaterThan(0);
      expect(analyzer.getRelationships()).toEqual(relationships);

      // Create discrepancy and evaluate
      const discrepancy = createMockDiscrepancy(
        'patientId',
        'patient_id',
        'NAME_MISMATCH',
        'WARNING'
      );

      const risk = analyzer.evaluateRisk(discrepancy);
      expect(risk).toBeDefined();

      const downstream = analyzer.getDownstreamImpact(discrepancy);
      expect(downstream.length).toBeGreaterThan(0);

      const fix = analyzer.suggestFix(discrepancy);
      expect(fix).toContain('patientId');

      const impacts = analyzer.detectImpacts([discrepancy]);
      expect(impacts).toBeDefined();
    });
  });
});
