/**
 * Main module exports
 * Re-exports the primary SemanticChecker class for external use
 */

export { SemanticChecker, createSemanticChecker, type SemanticCheckerOptions } from './SemanticChecker.js';

export type {
  InterfaceDefinition,
  FieldDefinition,
  TypeDescriptor,
  Discrepancy,
  DiscrepancyReport,
  ImpactChain,
  SemanticMatch,
  DiscrepancyType,
  Severity,
  RiskLevel,
} from './types/index.js';

export { ParserDispatcher } from './parsers/index.js';
export { ComparisonEngine } from './core/ComparisonEngine.js';
export { ImpactAnalyzer } from './core/ImpactAnalyzer.js';
export { ReportGenerator } from './reports/ReportGenerator.js';
export { HtmlReportGenerator } from './reports/HtmlReportGenerator.js';