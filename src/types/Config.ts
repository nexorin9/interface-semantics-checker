/**
 * Configuration Types for Interface Semantics Checker
 */

/** Rule configuration for semantic detection */
export interface RuleConfig {
  /** Minimum similarity threshold for field name matching (0-1) */
  similarityThreshold: number;
  /** Minimum similarity for ambiguous match detection (0-1) */
  ambiguousThreshold: number;
  /** List of required fields that must be checked */
  requiredFields: string[];
  /** Enable specific discrepancy type detection */
  enableNameMismatch: boolean;
  enableTypeMismatch: boolean;
  enableEnumMismatch: boolean;
  enableSemanticMismatch: boolean;
}

/** Field alias mapping for Chinese/English synonyms */
export interface AliasMap {
  /** Map of normalized field name to list of equivalent names */
  [normalizedName: string]: string[];
}

/** CLI arguments parsed from command line */
export interface CLIArgs {
  input?: string;
  output?: string;
  format?: string[];
  threshold?: number;
  parallel?: number;
  verbose?: boolean;
  repl?: boolean;
  exportFixes?: boolean;
  help?: boolean;
  version?: boolean;
}

/** Default configuration values */
export const DEFAULT_CONFIG: Readonly<FullConfig> = {
  input: '',
  output: './output',
  format: ['json', 'html'],
  parallel: 4,
  verbose: false,
  repl: false,
  exportFixes: false,
  rules: {
    similarityThreshold: 0.75,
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
  aliasMap: {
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
    /** Interfaces to include in analysis (empty = all) */
    interfaces: [] as string[],
    /** Interfaces to exclude from analysis */
    exclude: [] as string[],
  },
};

/** Complete configuration structure */
export interface FullConfig {
  input: string;
  output: string;
  format: string[];
  parallel: number;
  verbose: boolean;
  repl: boolean;
  exportFixes: boolean;
  rules: RuleConfig;
  aliasMap: AliasMap;
  whitelist: {
    interfaces: string[];
    exclude: string[];
  };
}

/** Config manager class for loading and merging configurations */
export class ConfigManager {
  private config: FullConfig;

  constructor() {
    this.config = { ...DEFAULT_CONFIG } as FullConfig;
  }

  /**
   * Load and merge configuration from multiple sources
   * Priority: CLI args > .env > defaults
   */
  loadConfig(cliArgs?: Partial<CLIArgs>): FullConfig {
    // Start with defaults
    let merged = { ...DEFAULT_CONFIG } as FullConfig;

    // Merge .env values if they exist
    merged = this.mergeEnvConfig(merged);

    // Merge CLI arguments
    if (cliArgs) {
      merged = this.mergeCliConfig(merged, cliArgs);
    }

    this.config = merged;
    return this.config;
  }

  /**
   * Get current configuration
   */
  getConfig(): FullConfig {
    return this.config;
  }

  /**
   * Get rule configuration
   */
  getRuleConfig(): RuleConfig {
    return this.config.rules;
  }

  /**
   * Get alias map for field name matching
   */
  getAliasMap(): AliasMap {
    return this.config.aliasMap;
  }

  /**
   * Get whitelist configuration
   */
  getWhitelist(): { interfaces: string[]; exclude: string[] } {
    return this.config.whitelist;
  }

  /**
   * Merge .env configuration into config
   */
  private mergeEnvConfig(config: FullConfig): FullConfig {
    const envConfig: Partial<FullConfig> = {};

    if (process.env.INTERFACE_INPUT) {
      envConfig.input = process.env.INTERFACE_INPUT;
    }
    if (process.env.INTERFACE_OUTPUT) {
      envConfig.output = process.env.INTERFACE_OUTPUT;
    }
    if (process.env.INTERFACE_THRESHOLD) {
      const threshold = parseFloat(process.env.INTERFACE_THRESHOLD);
      if (!isNaN(threshold) && threshold >= 0 && threshold <= 1) {
        envConfig.rules = {
          ...config.rules,
          similarityThreshold: threshold,
        };
      }
    }
    if (process.env.INTERFACE_PARALLEL) {
      const parallel = parseInt(process.env.INTERFACE_PARALLEL, 10);
      if (!isNaN(parallel) && parallel > 0) {
        envConfig.parallel = parallel;
      }
    }
    if (process.env.INTERFACE_VERBOSE === 'true') {
      envConfig.verbose = true;
    }

    return { ...config, ...envConfig };
  }

  /**
   * Merge CLI arguments into config
   */
  private mergeCliConfig(config: FullConfig, cliArgs: Partial<CLIArgs>): FullConfig {
    const merged = { ...config };

    if (cliArgs.input !== undefined) {
      merged.input = cliArgs.input;
    }
    if (cliArgs.output !== undefined) {
      merged.output = cliArgs.output;
    }
    if (cliArgs.format !== undefined) {
      merged.format = cliArgs.format;
    }
    if (cliArgs.threshold !== undefined) {
      merged.rules = {
        ...merged.rules,
        similarityThreshold: cliArgs.threshold,
      };
    }
    if (cliArgs.parallel !== undefined) {
      merged.parallel = cliArgs.parallel;
    }
    if (cliArgs.verbose !== undefined) {
      merged.verbose = cliArgs.verbose;
    }
    if (cliArgs.repl !== undefined) {
      merged.repl = cliArgs.repl;
    }
    if (cliArgs.exportFixes !== undefined) {
      merged.exportFixes = cliArgs.exportFixes;
    }

    return merged;
  }
}