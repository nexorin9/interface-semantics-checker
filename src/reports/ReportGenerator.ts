/**
 * Report Generator
 * Generates discrepancy reports in JSON and CSV formats
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import type {
  DiscrepancyReport,
  Discrepancy,
} from '../types/index.js';

export interface CsvRow {
  source1: string;
  field1: string;
  source2: string;
  field2: string;
  type: string;
  severity: string;
  description: string;
  affectedSystems: string;
}

export interface SummaryObject {
  totalDiscrepancies: number;
  bySeverity: {
    ERROR: number;
    WARNING: number;
    SUGGESTION: number;
  };
  byType: Record<string, number>;
  highRiskImpactCount: number;
  interfacesAnalyzed: string[];
}

/**
 * ReportGenerator - generates standardized discrepancy reports
 */
export class ReportGenerator {
  /**
   * Generate a JSON string from a DiscrepancyReport
   */
  generateJsonReport(report: DiscrepancyReport): string {
    return JSON.stringify(report, null, 2);
  }

  /**
   * Generate a CSV string from an array of discrepancies
   */
  generateCsvReport(discrepancies: Discrepancy[]): string {
    const headers = [
      'source1',
      'field1',
      'source2',
      'field2',
      'type',
      'severity',
      'description',
      'affectedSystems',
    ];

    const rows: string[][] = [headers];

    for (const d of discrepancies) {
      const source1 = d.affectedInterfaces[0] || '';
      const source2 = d.affectedInterfaces[1] || '';
      const field1 = d.field1.name;
      const field2 = d.field2.name;
      const type = d.discrepancyType;
      const severity = d.severity;
      const description = `"${d.description.replace(/"/g, '""')}"`;
      const affectedSystems = `"${d.affectedInterfaces.join(';')}"`;

      rows.push([source1, field1, source2, field2, type, severity, description, affectedSystems]);
    }

    return rows.map((row) => row.join(',')).join('\n');
  }

  /**
   * Generate a summary object from a DiscrepancyReport
   */
  generateSummary(report: DiscrepancyReport): SummaryObject {
    const bySeverity = {
      ERROR: 0,
      WARNING: 0,
      SUGGESTION: 0,
    };

    const byType: Record<string, number> = {};

    for (const d of report.discrepancies) {
      bySeverity[d.severity]++;
      byType[d.discrepancyType] = (byType[d.discrepancyType] || 0) + 1;
    }

    const highRiskImpactCount = report.impactChains.filter(
      (ic) => ic.riskLevel === 'HIGH' || ic.riskLevel === 'CRITICAL'
    ).length;

    const interfacesAnalyzed = report.interfaces.map((i) => i.name);

    return {
      totalDiscrepancies: report.discrepancies.length,
      bySeverity,
      byType,
      highRiskImpactCount,
      interfacesAnalyzed,
    };
  }

  /**
   * Save a DiscrepancyReport to file in the specified format(s)
   */
  async saveReport(
    report: DiscrepancyReport,
    outputPath: string,
    format: 'json' | 'csv' | 'both'
  ): Promise<string[]> {
    const savedFiles: string[] = [];
    const outputDir = path.dirname(outputPath);
    const baseName = path.basename(outputPath, path.extname(outputPath));

    // Ensure output directory exists
    await fs.mkdir(outputDir, { recursive: true });

    if (format === 'json' || format === 'both') {
      const jsonPath = path.join(outputDir, `${baseName}.json`);
      const jsonContent = this.generateJsonReport(report);
      await fs.writeFile(jsonPath, jsonContent, 'utf-8');
      savedFiles.push(jsonPath);
    }

    if (format === 'csv' || format === 'both') {
      const csvPath = path.join(outputDir, `${baseName}.csv`);
      const csvContent = this.generateCsvReport(report.discrepancies);
      await fs.writeFile(csvPath, csvContent, 'utf-8');
      savedFiles.push(csvPath);
    }

    return savedFiles;
  }

  /**
   * Save a summary report to a JSON file
   */
  async saveSummary(summary: SummaryObject, outputPath: string): Promise<void> {
    const outputDir = path.dirname(outputPath);
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(outputPath, JSON.stringify(summary, null, 2), 'utf-8');
  }

  /**
   * Generate and save a complete report with all formats
   */
  async generateAndSave(
    report: DiscrepancyReport,
    outputPath: string,
    formats: Array<'json' | 'csv' | 'summary'>
  ): Promise<string[]> {
    const savedFiles: string[] = [];
    const outputDir = path.dirname(outputPath);
    const baseName = path.basename(outputPath, path.extname(outputPath));

    for (const format of formats) {
      switch (format) {
        case 'json': {
          const jsonPath = path.join(outputDir, `${baseName}.json`);
          await fs.writeFile(jsonPath, this.generateJsonReport(report), 'utf-8');
          savedFiles.push(jsonPath);
          break;
        }
        case 'csv': {
          const csvPath = path.join(outputDir, `${baseName}.csv`);
          await fs.writeFile(csvPath, this.generateCsvReport(report.discrepancies), 'utf-8');
          savedFiles.push(csvPath);
          break;
        }
        case 'summary': {
          const summaryPath = path.join(outputDir, `${baseName}-summary.json`);
          await this.saveSummary(this.generateSummary(report), summaryPath);
          savedFiles.push(summaryPath);
          break;
        }
      }
    }

    return savedFiles;
  }
}

export default ReportGenerator;
