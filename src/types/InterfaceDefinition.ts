/**
 * Core Type Definitions for Interface Semantics Checker
 * Defines the data structures used across parsers, comparison engine, and report generators
 */

/** Supported interface definition types */
export type InterfaceType = 'WSDL' | 'JSON_SCHEMA' | 'DICOM';

/** Primitive type descriptors */
export type PrimitiveType = 'string' | 'number' | 'boolean' | 'integer' | 'object' | 'array' | 'date' | 'datetime' | 'time' | 'binary' | 'unknown';

/** Field constraint definitions */
export interface FieldConstraints {
  /** Enum values (for enumerated fields) */
  enums?: string[];
  /** Minimum value (for numeric types) */
  min?: number;
  /** Maximum value (for numeric types) */
  max?: number;
  /** Minimum length (for string types) */
  minLength?: number;
  /** Maximum length (for string types) */
  maxLength?: number;
  /** Whether the field is required */
  required?: boolean;
  /** Pattern regex (for string types) */
  pattern?: string;
}

/** Type descriptor for field data types */
export interface TypeDescriptor {
  /** Primitive type of the field */
  primitiveType: PrimitiveType;
  /** Whether the field is an array */
  isArray: boolean;
  /** Generic type for arrays/collections */
  genericType?: string;
  /** For object types, list of nested property names */
  nestedProperties?: string[];
}

/** Field annotation metadata */
export interface FieldAnnotations {
  /** Description from documentation/comments */
  description?: string;
  /** Original name in source definition */
  originalName?: string;
  /** Deprecation status */
  deprecated?: boolean;
  /** Custom metadata key-value pairs */
  [key: string]: unknown;
}

/** Single field definition within an interface */
export interface FieldDefinition {
  /** Field name */
  name: string;
  /** Data type descriptor */
  type: TypeDescriptor;
  /** Field description from documentation */
  description?: string;
  /** Field constraints (enums, ranges, required, etc.) */
  constraints?: FieldConstraints;
  /** Additional annotations/metadata */
  annotations?: FieldAnnotations;
}

/** Complete interface definition parsed from WSDL/JSON Schema/DICOM IOD */
export interface InterfaceDefinition {
  /** Unique identifier for this interface */
  id: string;
  /** Human-readable interface name */
  name: string;
  /** Source system (e.g., HIS, LIS, PACS) */
  system: string;
  /** Version string */
  version?: string;
  /** Interface definition type */
  type: InterfaceType;
  /** List of fields in this interface */
  fields: FieldDefinition[];
  /** Source file path */
  sourceFile?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/** Match type for semantic field matching */
export type MatchType = 'EXACT' | 'SIMILAR' | 'AMBIGUOUS' | 'NONE';

/** Semantic match result between two fields */
export interface SemanticMatch {
  /** Source field */
  sourceField: FieldDefinition;
  /** Target field */
  targetField: FieldDefinition;
  /** Similarity score (0-1) */
  similarity: number;
  /** Type of match */
  matchType: MatchType;
  /** Reason for match type (e.g., "exact match", "similar name", "matched via alias") */
  reason?: string;
}

/** Discrepancy types detected during comparison */
export type DiscrepancyType =
  | 'NAME_MISMATCH'      // Field names differ
  | 'TYPE_MISMATCH'      // Data types differ
  | 'ENUM_MISMATCH'      // Enumerated values differ
  | 'SEMANTIC_MISMATCH'  // Same semantic field but different representation
  | 'CONSTRAINT_MISMATCH' // Field constraints differ (required vs optional, length limits, etc.)
  | 'DESCRIPTION_MISMATCH'; // Descriptions are inconsistent

/** Severity levels for discrepancies */
export type Severity = 'SUGGESTION' | 'WARNING' | 'ERROR';

/** A detected discrepancy between two interfaces */
export interface Discrepancy {
  /** First field involved */
  field1: FieldDefinition;
  /** Second field involved */
  field2: FieldDefinition;
  /** Type of discrepancy */
  discrepancyType: DiscrepancyType;
  /** Severity level */
  severity: Severity;
  /** Human-readable description of the discrepancy */
  description: string;
  /** List of affected interface names */
  affectedInterfaces: string[];
  /** Optional suggested fix */
  suggestedFix?: string;
  /** Match information if this was found via semantic matching */
  semanticMatch?: SemanticMatch;
}

/** Risk levels for impact assessment */
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

/** Downstream impact chain for a discrepancy */
export interface ImpactChain {
  /** The discrepancy causing the impact */
  discrepancy: Discrepancy;
  /** List of downstream systems/interfaces affected */
  impactedDownstream: string[];
  /** Assessed risk level */
  riskLevel: RiskLevel;
  /** Explanation of the impact */
  impactDescription: string;
  /** Estimated effort to fix (1-10 scale) */
  fixEffort?: number;
}

/** Summary statistics for a discrepancy report */
export interface ReportSummary {
  /** Total number of discrepancies found */
  totalDiscrepancies: number;
  /** Count by severity level */
  bySeverity: {
    ERROR: number;
    WARNING: number;
    SUGGESTION: number;
  };
  /** Count by discrepancy type */
  byType: Record<DiscrepancyType, number>;
  /** High-risk impact chains count */
  highRiskImpactCount: number;
  /** Interfaces analyzed */
  interfacesAnalyzed: string[];
}

/** Complete discrepancy report structure */
export interface DiscrepancyReport {
  /** Interfaces that were compared */
  interfaces: InterfaceDefinition[];
  /** All detected discrepancies */
  discrepancies: Discrepancy[];
  /** Impact chains for high-risk discrepancies */
  impactChains: ImpactChain[];
  /** Summary statistics */
  summary: ReportSummary;
  /** Report generation timestamp */
  generatedAt: string;
  /** Tool version */
  version: string;
}

/** Field mapping suggestion for fixing discrepancies */
export interface FieldMapping {
  sourceField: string;
  targetField: string;
  mappingDirection: 'source_to_target' | 'target_to_source' | 'bidirectional';
  confidence: number;
}

/** Type conversion suggestion */
export interface TypeConversion {
  sourceType: TypeDescriptor;
  targetType: TypeDescriptor;
  /** Code snippet for conversion function */
  conversionCode: string;
}

/** Enum value mapping */
export interface EnumMapping {
  sourceEnum: string[];
  targetEnum: string[];
  /** Mapped pairs */
  mappings: Array<{ source: string; target: string }>;
  /** Unmapped values */
  unmappedSource: string[];
  unmappedTarget: string[];
}

/** Fix suggestion for a single discrepancy */
export interface DiscrepancyFixSuggestion {
  discrepancy: Discrepancy;
  fieldMapping?: FieldMapping;
  typeConversion?: TypeConversion;
  enumMapping?: EnumMapping;
  /** Markdown formatted fix instructions */
  fixInstructions: string;
}

/** Complete fix report */
export interface FixReport {
  suggestions: DiscrepancyFixSuggestion[];
  /** Summary of fix effort */
  totalEstimatedEffort: number;
  generatedAt: string;
}

/** Priority sorting criteria */
export interface PriorityScore {
  discrepancy: Discrepancy;
  impactScore: number;
  fixEffort: number;
  priority: number; // Lower number = higher priority
}

/** Grouped discrepancies by type */
export type DiscrepancyGroup = Map<DiscrepancyType, Discrepancy[]>;

/** Complete priority report */
export interface PriorityReport {
  /** Discrepancies with priority scores, sorted by priority */
  priorityScores: PriorityScore[];
  /** Summary grouped by discrepancy type */
  byType: Record<string, { count: number; avgPriority: number }>;
  /** Summary grouped by severity */
  bySeverity: Record<Severity, number>;
  /** Total estimated fix effort (relative units) */
  totalEstimatedEffort: number;
  /** Report generation timestamp */
  generatedAt: string;
}
