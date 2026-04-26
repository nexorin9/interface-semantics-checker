/**
 * Type definitions index
 * Re-exports all type definitions for the Interface Semantics Checker
 */

// Config types
export {
  type RuleConfig,
  type AliasMap,
  type CLIArgs,
  type FullConfig,
  ConfigManager,
  DEFAULT_CONFIG,
} from './Config.js';

// Interface definition types
export {
  type InterfaceType,
  type PrimitiveType,
  type FieldConstraints,
  type TypeDescriptor,
  type FieldAnnotations,
  type FieldDefinition,
  type InterfaceDefinition,
  type MatchType,
  type SemanticMatch,
  type DiscrepancyType,
  type Severity,
  type Discrepancy,
  type RiskLevel,
  type ImpactChain,
  type ReportSummary,
  type DiscrepancyReport,
  type FieldMapping,
  type TypeConversion,
  type EnumMapping,
  type DiscrepancyFixSuggestion,
  type FixReport,
  type PriorityScore,
  type DiscrepancyGroup,
  type PriorityReport,
} from './InterfaceDefinition.js';