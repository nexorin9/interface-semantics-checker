/**
 * Unit tests for ReportGenerator
 */

import { describe, it, expect } from 'vitest';
import { ReportGenerator } from '../reports/ReportGenerator.js';
import type {
  DiscrepancyReport,
  Discrepancy,
  InterfaceDefinition,
  FieldDefinition,
  ImpactChain,
} from '../types/index.js';

function createMockField(name: string, type: string = 'string'): FieldDefinition {
  return {
    name,
    type: {
      primitiveType: type as any,
      isArray: false,
    },
  };
}

function createMockInterface(id: string, name: string, system: string): InterfaceDefinition {
  return {
    id,
    name,
    system,
    type: 'WSDL',
    fields: [],
  };
}

function createMockDiscrepancy(
  name1: string,
  name2: string,
  discrepancyType: Discrepancy['discrepancyType'],
  severity: Discrepancy['severity']
): Discrepancy {
  return {
    field1: createMockField(name1),
    field2: createMockField(name2),
    discrepancyType,
    severity,
    description: `Mock discrepancy between ${name1} and ${name2}`,
    affectedInterfaces: ['HIS', 'LIS'],
  };
}

function createMockReport(): DiscrepancyReport {
  const interfaces = [
    createMockInterface('iface1', 'HIS-Patient', 'HIS'),
    createMockInterface('iface2', 'LIS-Patient', 'LIS'),
  ];

  const discrepancies: Discrepancy[] = [
    createMockDiscrepancy('patientId', 'patient_id', 'NAME_MISMATCH', 'WARNING'),
    createMockDiscrepancy('patientName', 'patient_name', 'NAME_MISMATCH', 'SUGGESTION'),
    createMockDiscrepancy('age', 'age', 'TYPE_MISMATCH', 'ERROR'),
  ];

  const impactChains: ImpactChain[] = [
    {
      discrepancy: discrepancies[0],
      impactedDownstream: ['Billing', 'Pharmacy'],
      riskLevel: 'HIGH',
      impactDescription: 'Patient ID mismatch affects downstream billing and pharmacy systems',
    },
  ];

  return {
    interfaces,
    discrepancies,
    impactChains,
    summary: {
      totalDiscrepancies: 3,
      bySeverity: { ERROR: 1, WARNING: 1, SUGGESTION: 1 },
      byType: { NAME_MISMATCH: 2, TYPE_MISMATCH: 1, ENUM_MISMATCH: 0, SEMANTIC_MISMATCH: 0, CONSTRAINT_MISMATCH: 0, DESCRIPTION_MISMATCH: 0 },
      highRiskImpactCount: 1,
      interfacesAnalyzed: ['HIS-Patient', 'LIS-Patient'],
    },
    generatedAt: new Date().toISOString(),
    version: '1.0.0',
  };
}

describe('ReportGenerator', () => {
  const generator = new ReportGenerator();

  describe('generateJsonReport', () => {
    it('should generate valid JSON string', () => {
      const report = createMockReport();
      const json = generator.generateJsonReport(report);

      expect(() => JSON.parse(json)).not.toThrow();
    });

    it('should include all required fields', () => {
      const report = createMockReport();
      const json = generator.generateJsonReport(report);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('interfaces');
      expect(parsed).toHaveProperty('discrepancies');
      expect(parsed).toHaveProperty('impactChains');
      expect(parsed).toHaveProperty('summary');
      expect(parsed).toHaveProperty('generatedAt');
      expect(parsed).toHaveProperty('version');
    });

    it('should format JSON with indentation', () => {
      const report = createMockReport();
      const json = generator.generateJsonReport(report);

      // Should have newlines (formatted, not minified)
      expect(json).toContain('\n');
    });
  });

  describe('generateCsvReport', () => {
    it('should include CSV headers', () => {
      const discrepancies = createMockReport().discrepancies;
      const csv = generator.generateCsvReport(discrepancies);

      expect(csv).toContain('source1');
      expect(csv).toContain('field1');
      expect(csv).toContain('source2');
      expect(csv).toContain('field2');
      expect(csv).toContain('type');
      expect(csv).toContain('severity');
      expect(csv).toContain('description');
      expect(csv).toContain('affectedSystems');
    });

    it('should have correct number of rows', () => {
      const discrepancies = createMockReport().discrepancies;
      const csv = generator.generateCsvReport(discrepancies);
      const lines = csv.split('\n');

      // Header + 3 data rows
      expect(lines.length).toBe(4);
    });

    it('should escape quotes in description', () => {
      const discrepancies: Discrepancy[] = [
        {
          ...createMockDiscrepancy('field1', 'field2', 'NAME_MISMATCH', 'WARNING'),
          description: 'Field has a "quote" in description',
        },
      ];
      const csv = generator.generateCsvReport(discrepancies);

      // Quotes should be doubled for CSV escaping
      expect(csv).toContain('""quote""');
    });
  });

  describe('generateSummary', () => {
    it('should count discrepancies by severity', () => {
      const report = createMockReport();
      const summary = generator.generateSummary(report);

      expect(summary.bySeverity.ERROR).toBe(1);
      expect(summary.bySeverity.WARNING).toBe(1);
      expect(summary.bySeverity.SUGGESTION).toBe(1);
    });

    it('should count discrepancies by type', () => {
      const report = createMockReport();
      const summary = generator.generateSummary(report);

      expect(summary.byType['NAME_MISMATCH']).toBe(2);
      expect(summary.byType['TYPE_MISMATCH']).toBe(1);
    });

    it('should count high risk impacts', () => {
      const report = createMockReport();
      const summary = generator.generateSummary(report);

      expect(summary.highRiskImpactCount).toBe(1);
    });

    it('should list analyzed interfaces', () => {
      const report = createMockReport();
      const summary = generator.generateSummary(report);

      expect(summary.interfacesAnalyzed).toContain('HIS-Patient');
      expect(summary.interfacesAnalyzed).toContain('LIS-Patient');
    });
  });

  describe('saveReport', () => {
    it('should return array with json file path for json format', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');

      const report = createMockReport();
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'report-test-'));
      const outputPath = path.join(tempDir, 'report');

      const files = await generator.saveReport(report, outputPath, 'json');
      expect(files.length).toBe(1);
      expect(files[0].endsWith('.json')).toBe(true);

      // Verify file exists and has content
      const content = await fs.readFile(files[0], 'utf-8');
      expect(() => JSON.parse(content)).not.toThrow();

      // Cleanup
      await fs.rm(tempDir, { recursive: true });
    });

    it('should return array with csv file path for csv format', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');

      const report = createMockReport();
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'report-test-'));
      const outputPath = path.join(tempDir, 'report');

      const files = await generator.saveReport(report, outputPath, 'csv');
      expect(files.length).toBe(1);
      expect(files[0].endsWith('.csv')).toBe(true);

      // Verify file exists and has content
      const content = await fs.readFile(files[0], 'utf-8');
      expect(content).toContain('source1');

      // Cleanup
      await fs.rm(tempDir, { recursive: true });
    });

    it('should return array with both json and csv for both format', async () => {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');

      const report = createMockReport();
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'report-test-'));
      const outputPath = path.join(tempDir, 'report');

      const files = await generator.saveReport(report, outputPath, 'both');
      expect(files.length).toBe(2);
      expect(files.some((f) => f.endsWith('.json'))).toBe(true);
      expect(files.some((f) => f.endsWith('.csv'))).toBe(true);

      // Cleanup
      await fs.rm(tempDir, { recursive: true });
    });
  });
});
