/**
 * SemanticChecker - Main Orchestrator
 * Coordinates the entire interface semantics checking workflow:
 * ParserDispatcher → ComparisonEngine → ImpactAnalyzer → ReportGenerator
 */

import type {
  InterfaceDefinition,
  Discrepancy,
  DiscrepancyReport,
  DiscrepancyType,
  Severity,
  ImpactChain,
  ReportSummary,
  FullConfig,
} from './types/index.js';

import { ParserDispatcher } from './parsers/index.js';
import { ComparisonEngine, type ComparisonOptions } from './core/ComparisonEngine.js';
import { ImpactAnalyzer } from './core/ImpactAnalyzer.js';
import { ReportGenerator } from './reports/ReportGenerator.js';
import { HtmlReportGenerator } from './reports/HtmlReportGenerator.js';

export interface SemanticCheckerOptions {
  input: string;
  output: string;
  format?: string[];
  threshold?: number;
  parallel?: number;
  verbose?: boolean;
  rules?: FullConfig['rules'];
  aliasMap?: FullConfig['aliasMap'];
}

/**
 * Tool version
 */
const TOOL_VERSION = '1.0.0';

/**
 * SemanticChecker - Main orchestrator class for interface semantics checking
 */
export class SemanticChecker {
  private config: FullConfig;
  private parserDispatcher: ParserDispatcher;
  private comparisonEngine: ComparisonEngine;
  private impactAnalyzer: ImpactAnalyzer;
  private reportGenerator: ReportGenerator;
  private htmlReportGenerator: HtmlReportGenerator;

  constructor(config: FullConfig) {
    this.config = config;

    // Initialize parser dispatcher with parallel settings
    this.parserDispatcher = new ParserDispatcher({
      parallel: config.parallel,
      verbose: config.verbose
    });

    // Initialize comparison engine with config
    const comparisonOptions: ComparisonOptions = {
      rules: config.rules,
      aliasMap: config.aliasMap,
      similarityThreshold: config.rules.similarityThreshold,
      verbose: config.verbose,
    };
    this.comparisonEngine = new ComparisonEngine(comparisonOptions);

    // Initialize impact analyzer
    this.impactAnalyzer = new ImpactAnalyzer();

    // Initialize report generators
    this.reportGenerator = new ReportGenerator();
    this.htmlReportGenerator = new HtmlReportGenerator({
      title: '接口语义偏差台账报告',
    });
  }

  /**
   * Load interface definitions from input path
   */
  async loadInterfaces(inputPath: string): Promise<InterfaceDefinition[]> {
    if (this.config.verbose) {
      console.log(`[SemanticChecker] Loading interfaces from: ${inputPath}`);
    }

    try {
      // Parse the input directory or file
      const interfaces = await this.parserDispatcher.parseDirectory(inputPath);

      if (this.config.verbose) {
        console.log(`[SemanticChecker] Loaded ${interfaces.length} interfaces`);
      }

      return interfaces;
    } catch (error) {
      throw new Error(`Failed to load interfaces from ${inputPath}: ${error}`);
    }
  }

  /**
   * Detect discrepancies between loaded interfaces
   */
  detectDiscrepancies(interfaces: InterfaceDefinition[]): Discrepancy[] {
    if (this.config.verbose) {
      console.log(`[SemanticChecker] Detecting discrepancies among ${interfaces.length} interfaces`);
    }

    const discrepancies = this.comparisonEngine.detectDiscrepancies(interfaces);

    if (this.config.verbose) {
      console.log(`[SemanticChecker] Found ${discrepancies.length} discrepancies`);
    }

    return discrepancies;
  }

  /**
   * Analyze downstream impact of discrepancies
   */
  analyzeImpact(discrepancies: Discrepancy[], interfaces: InterfaceDefinition[]): ImpactChain[] {
    if (this.config.verbose) {
      console.log(`[SemanticChecker] Analyzing impact for ${discrepancies.length} discrepancies`);
    }

    // First, infer relationships between interfaces
    this.impactAnalyzer.analyzeRelationships(interfaces);

    // Then detect impact chains
    const impactChains = this.impactAnalyzer.detectImpacts(discrepancies);

    if (this.config.verbose) {
      const highRisk = impactChains.filter((ic) => ic.riskLevel === 'HIGH' || ic.riskLevel === 'CRITICAL').length;
      console.log(`[SemanticChecker] Found ${impactChains.length} impact chains (${highRisk} high risk)`);
    }

    return impactChains;
  }

  /**
   * Generate the complete discrepancy report
   */
  generateReport(
    interfaces: InterfaceDefinition[],
    discrepancies: Discrepancy[],
    impactChains: ImpactChain[]
  ): DiscrepancyReport {
    if (this.config.verbose) {
      console.log(`[SemanticChecker] Generating discrepancy report`);
    }

    // Generate summary
    const summary = this.generateSummary(interfaces, discrepancies, impactChains);

    const report: DiscrepancyReport = {
      interfaces,
      discrepancies,
      impactChains,
      summary,
      generatedAt: new Date().toISOString(),
      version: TOOL_VERSION,
    };

    return report;
  }

  /**
   * Generate summary statistics for the report
   */
  private generateSummary(
    interfaces: InterfaceDefinition[],
    discrepancies: Discrepancy[],
    impactChains: ImpactChain[]
  ): ReportSummary {
    // Count by severity
    const bySeverity: Record<Severity, number> = {
      ERROR: 0,
      WARNING: 0,
      SUGGESTION: 0,
    };

    // Count by discrepancy type
    const byType: Record<DiscrepancyType, number> = {} as Record<DiscrepancyType, number>;

    for (const d of discrepancies) {
      bySeverity[d.severity]++;
      byType[d.discrepancyType] = (byType[d.discrepancyType] || 0) + 1;
    }

    // Count high-risk impact chains
    const highRiskImpactCount = impactChains.filter(
      (ic) => ic.riskLevel === 'HIGH' || ic.riskLevel === 'CRITICAL'
    ).length;

    return {
      totalDiscrepancies: discrepancies.length,
      bySeverity,
      byType,
      highRiskImpactCount,
      interfacesAnalyzed: interfaces.map((i) => i.name),
    };
  }

  /**
   * Save reports to files
   */
  async saveReports(
    report: DiscrepancyReport,
    options: {
      outputPath: string;
      formats: string[];
    }
  ): Promise<string[]> {
    const { outputPath, formats } = options;
    const savedFiles: string[] = [];

    if (this.config.verbose) {
      console.log(`[SemanticChecker] Saving reports to: ${outputPath}`);
    }

    for (const format of formats) {
      try {
        switch (format.toLowerCase()) {
          case 'json':
          case 'csv':
          case 'summary': {
            const formatArray = formats.filter((f) =>
              ['json', 'csv', 'summary'].includes(f.toLowerCase())
            ) as Array<'json' | 'csv' | 'summary'>;
            const files = await this.reportGenerator.generateAndSave(report, outputPath, formatArray);
            savedFiles.push(...files);
            break;
          }
          case 'html': {
            const htmlOutput = outputPath.endsWith('.html')
              ? outputPath
              : `${outputPath}.html`;
            await this.htmlReportGenerator.generateAndSave(report, htmlOutput);
            savedFiles.push(htmlOutput);
            break;
          }
          default:
            if (this.config.verbose) {
              console.warn(`[SemanticChecker] Unknown format: ${format}, skipping`);
            }
        }
      } catch (error) {
        console.error(`[SemanticChecker] Failed to save ${format} report: ${error}`);
      }
    }

    if (this.config.verbose) {
      console.log(`[SemanticChecker] Saved ${savedFiles.length} report files`);
    }

    return savedFiles;
  }

  /**
   * Run the complete semantic checking workflow
   */
  async run(): Promise<DiscrepancyReport | null> {
    if (!this.config.input) {
      throw new Error('Input path not configured');
    }

    try {
      // Step 1: Load interfaces
      if (this.config.verbose) {
        console.log('[SemanticChecker] === Starting semantic check ===');
      }
      const interfaces = await this.loadInterfaces(this.config.input);

      if (interfaces.length < 2) {
        console.warn('[SemanticChecker] Warning: Less than 2 interfaces found, comparison may be limited');
      }

      // Step 2: Detect discrepancies
      const discrepancies = this.detectDiscrepancies(interfaces);

      // Step 3: Analyze impact
      const impactChains = this.analyzeImpact(discrepancies, interfaces);

      // Step 4: Generate report
      const report = this.generateReport(interfaces, discrepancies, impactChains);

      if (this.config.verbose) {
        console.log('[SemanticChecker] === Semantic check complete ===');
        console.log(`  Interfaces analyzed: ${interfaces.length}`);
        console.log(`  Discrepancies found: ${discrepancies.length}`);
        console.log(`  Impact chains: ${impactChains.length}`);
      }

      return report;
    } catch (error) {
      console.error(`[SemanticChecker] Error during semantic check: ${error}`);
      throw error;
    }
  }

  /**
   * Get the parser dispatcher for custom operations
   */
  getParserDispatcher(): ParserDispatcher {
    return this.parserDispatcher;
  }

  /**
   * Get the comparison engine for custom operations
   */
  getComparisonEngine(): ComparisonEngine {
    return this.comparisonEngine;
  }

  /**
   * Get the impact analyzer for custom operations
   */
  getImpactAnalyzer(): ImpactAnalyzer {
    return this.impactAnalyzer;
  }
}

/**
 * Factory function to create a SemanticChecker from simplified options
 */
export function createSemanticChecker(options: SemanticCheckerOptions): SemanticChecker {
  const fullConfig: FullConfig = {
    input: options.input || '',
    output: options.output || './output',
    format: options.format || ['json', 'html'],
    parallel: options.parallel || 4,
    verbose: options.verbose || false,
    repl: false,
    exportFixes: false,
    rules: options.rules || {
      similarityThreshold: options.threshold || 0.75,
      ambiguousThreshold: 0.6,
      requiredFields: [
        'patientId',
        'patientName',
        'visitId',
        'specimenId',
        'studyId',
        'reportId',
      ],
      enableNameMismatch: true,
      enableTypeMismatch: true,
      enableEnumMismatch: true,
      enableSemanticMismatch: true,
    },
    aliasMap: options.aliasMap || {
      patientid: ['patientId', 'patient_id', 'PatientID', '就诊ID', '病人ID', 'patientid'],
      patientname: ['patientName', 'patient_name', 'PatientName', '患者姓名', '病人姓名', 'patientname'],
      visitid: ['visitId', 'visit_id', 'VisitID', '就诊ID', '门诊ID', 'visitid', 'admissionId'],
      specimenid: ['specimenId', 'specimen_id', 'SpecimenID', '标本ID', '样本ID', 'specimenid'],
      studyid: ['studyId', 'study_id', 'StudyID', '检查ID', 'studyid', 'examId'],
      reportid: ['reportId', 'report_id', 'ReportID', '报告ID', 'reportid'],
      diagnosiscode: ['diagnosisCode', 'diagnosis_code', 'diagnosis_code', 'icdCode', 'ICD代码', '诊断编码'],
      doctorname: ['doctorName', 'doctor_name', 'DoctorName', '医师姓名', '医生姓名', 'doctorname'],
      departmentname: ['departmentName', 'department_name', 'DepartmentName', '科室名称', 'departmentname'],
    },
    whitelist: {
      interfaces: [],
      exclude: [],
    },
  };

  return new SemanticChecker(fullConfig);
}

export default SemanticChecker;