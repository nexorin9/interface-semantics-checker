/**
 * Impact Analyzer
 * Analyzes downstream impact of discrepancies between interface definitions
 */

import type {
  InterfaceDefinition,
  Discrepancy,
  ImpactChain,
  RiskLevel,
} from '../types/index.js';

import { normalizeFieldName } from './StringSimilarity.js';

/** Relationship type between interfaces */
export type RelationshipType = 'SHARES_FIELD' | 'KEY_FOREIGN_KEY' | 'DATA_FLOW' | 'SEMANTIC_SIMILARITY';

/** Relationship between two interfaces based on field analysis */
export interface Relationship {
  /** Source interface */
  source: InterfaceDefinition;
  /** Target interface */
  target: InterfaceDefinition;
  /** Type of relationship */
  relationshipType: RelationshipType;
  /** Shared or related fields */
  sharedFields: string[];
  /** Confidence score (0-1) */
  confidence: number;
  /** Description of the relationship */
  description: string;
}

/** Known downstream system patterns for hospital systems */
const DOWNSTREAM_PATTERNS: Record<string, string[]> = {
  HIS: ['LIS', 'PACS', 'RIS', 'EMR', 'CIS', 'RAD', 'OP'],
  LIS: ['EMR', 'HIS', 'REPORT', 'QC'],
  PACS: ['EMR', 'RIS', 'HIS', 'VIEWER'],
  RIS: ['EMR', 'PACS', 'HIS', 'REPORT'],
  EMR: ['CDR', '质控', '评审', '上报'],
  CIS: ['EMR', 'ICU', 'ORD'],
};

/** High-risk field patterns that indicate critical data */
const HIGH_RISK_FIELDS = [
  'patientid', 'patient_id', 'patientname', 'patient_name',
  'visitid', 'visit_id', 'admissionid', 'admission_id',
  'diagnosis', 'diagnosiscode', 'icd', 'prescription',
  'medication', 'allergy', 'bloodtype', 'rhfactor',
];

/** Fields that indicate data flow dependencies */
const DATA_FLOW_INDICATORS = [
  'report', 'result', 'order', 'request', 'specimen',
  'study', 'exam', 'image', 'document',
];

/**
 * Determine if a field is high-risk (critical data)
 */
function isHighRiskField(fieldName: string): boolean {
  const normalized = normalizeFieldName(fieldName);
  return HIGH_RISK_FIELDS.some((pattern) => normalized.includes(pattern));
}

/**
 * Determine if a field indicates data flow
 */
function indicatesDataFlow(fieldName: string): boolean {
  const normalized = normalizeFieldName(fieldName);
  return DATA_FLOW_INDICATORS.some((pattern) => normalized.includes(pattern));
}

/**
 * Infer relationships between interfaces based on field analysis
 */
export function inferRelationships(interfaces: InterfaceDefinition[]): Relationship[] {
  const relationships: Relationship[] = [];
  const checkedPairs = new Set<string>();

  for (let i = 0; i < interfaces.length; i++) {
    for (let j = i + 1; j < interfaces.length; j++) {
      const iface1 = interfaces[i];
      const iface2 = interfaces[j];
      const pairKey = `${iface1.id}:${iface2.id}`;

      if (checkedPairs.has(pairKey)) {
        continue;
      }
      checkedPairs.add(pairKey);

      const sharedFields = findSharedFields(iface1, iface2);
      const hasKeyFields = sharedFields.some((f) => isHighRiskField(f));
      const hasDataFlow = [...iface1.fields, ...iface2.fields].some((f) => indicatesDataFlow(f.name));

      // Determine relationship type and confidence
      let relationshipType: RelationshipType = 'SEMANTIC_SIMILARITY';
      let confidence = 0.5;
      let description = '';

      if (sharedFields.length > 0) {
        relationshipType = 'SHARES_FIELD';
        confidence = Math.min(0.3 + sharedFields.length * 0.15, 0.95);

        if (hasKeyFields) {
          relationshipType = 'KEY_FOREIGN_KEY';
          confidence = Math.min(confidence + 0.2, 0.98);
        }

        description = `共享字段: [${sharedFields.join(', ')}]`;
      }

      if (hasDataFlow && relationshipType !== 'KEY_FOREIGN_KEY') {
        relationshipType = 'DATA_FLOW';
        confidence = Math.min(confidence + 0.15, 0.9);
        description = description || '存在数据流向关系';
      }

      if (confidence > 0.3) {
        relationships.push({
          source: iface1,
          target: iface2,
          relationshipType,
          sharedFields,
          confidence,
          description,
        });
      }
    }
  }

  return relationships;
}

/**
 * Find shared field names between two interfaces
 */
function findSharedFields(iface1: InterfaceDefinition, iface2: InterfaceDefinition): string[] {
  const fields1 = new Set(iface1.fields.map((f) => normalizeFieldName(f.name)));
  const shared: string[] = [];

  for (const field of iface2.fields) {
    const normalized = normalizeFieldName(field.name);
    if (fields1.has(normalized)) {
      // Find original field names
      const orig1 = iface1.fields.find((f) => normalizeFieldName(f.name) === normalized);
      if (orig1) {
        shared.push(orig1.name);
      }
    }
  }

  return shared;
}

/**
 * Get affected downstream systems for a discrepancy
 */
export function getAffectedDownstream(discrepancy: Discrepancy): string[] {
  const affected = new Set<string>();
  const interfaces = discrepancy.affectedInterfaces;

  for (const ifaceName of interfaces) {
    // Extract system prefix (e.g., "HIS" from "HIS-Registration")
    const systemMatch = ifaceName.match(/^([A-Z]+)/);
    if (systemMatch) {
      const system = systemMatch[1];
      const downstream = DOWNSTREAM_PATTERNS[system] || [];
      downstream.forEach((d) => affected.add(d));
    }

    // Also add the interface name itself
    affected.add(ifaceName);
  }

  return Array.from(affected);
}

/**
 * Assess risk level based on discrepancy characteristics
 */
export function assessRiskLevel(discrepancy: Discrepancy, relationships: Relationship[]): RiskLevel {
  let riskScore = 0;

  // Base risk from severity
  switch (discrepancy.severity) {
    case 'ERROR':
      riskScore += 4;
      break;
    case 'WARNING':
      riskScore += 2;
      break;
    case 'SUGGESTION':
      riskScore += 1;
      break;
  }

  // Increase risk if high-risk fields are involved
  if (isHighRiskField(discrepancy.field1.name) || isHighRiskField(discrepancy.field2.name)) {
    riskScore += 3;
  }

  // Increase risk for certain discrepancy types
  switch (discrepancy.discrepancyType) {
    case 'TYPE_MISMATCH':
      riskScore += 2;
      break;
    case 'ENUM_MISMATCH':
      riskScore += 2;
      break;
    case 'NAME_MISMATCH':
      riskScore += 1;
      break;
    case 'CONSTRAINT_MISMATCH':
      riskScore += 1;
      break;
  }

  // Increase risk based on downstream impact
  const downstream = getAffectedDownstream(discrepancy);
  riskScore += Math.min(downstream.length * 0.5, 2);

  // Check if interfaces are closely related (high confidence relationship)
  const relatedInterfaces = discrepancy.affectedInterfaces;
  for (const rel of relationships) {
    const relInterfaces = [rel.source.name, rel.target.name];
    const shared = relInterfaces.filter((i) => relatedInterfaces.includes(i));
    if (shared.length === 2 && rel.confidence > 0.7) {
      riskScore += 1;
      break;
    }
  }

  // Map score to risk level
  if (riskScore >= 8) {
    return 'CRITICAL';
  }
  if (riskScore >= 5) {
    return 'HIGH';
  }
  if (riskScore >= 3) {
    return 'MEDIUM';
  }
  return 'LOW';
}

/**
 * Generate remediation hint for a discrepancy
 */
export function generateRemediationHint(discrepancy: Discrepancy): string {
  const field1Name = discrepancy.field1.name;
  const field2Name = discrepancy.field2.name;
  const affected = discrepancy.affectedInterfaces.join(' ↔ ');

  switch (discrepancy.discrepancyType) {
    case 'NAME_MISMATCH':
      return `建议统一字段命名：考虑在 "${field1Name}" 和 "${field2Name}" 之间选择一个标准名称，并在接口文档中明确注释。涉及接口: ${affected}`;

    case 'TYPE_MISMATCH': {
      const type1 = discrepancy.field1.type.primitiveType;
      const type2 = discrepancy.field2.type.primitiveType;
      return `数据类型不一致：${field1Name}(${type1}) vs ${field2Name}(${type2})。建议确认业务语义后统一类型定义，并在数据交换时增加类型转换逻辑。涉及接口: ${affected}`;
    }

    case 'ENUM_MISMATCH':
      return `枚举值不一致：建议建立枚举值对照表，明确哪些接口使用哪些枚举值，必要时在数据交换层做枚举值映射。涉及接口: ${affected}`;

    case 'SEMANTIC_MISMATCH':
      return `语义差异：两个字段名不同但可能指向相同业务实体。建议确认为同一概念后统一命名，或在文档中明确区分。涉及接口: ${affected}`;

    case 'CONSTRAINT_MISMATCH':
      return `约束不一致：建议统一必填/可选属性、长度限制等约束条件，确保数据质量。涉及接口: ${affected}`;

    case 'DESCRIPTION_MISMATCH':
      return `描述不一致：建议统一字段的业务描述，避免歧义。涉及接口: ${affected}`;

    default:
      return `需人工确认差异：${discrepancy.description}。涉及接口: ${affected}`;
  }
}

/**
 * Detect impact chains for a set of discrepancies
 */
export function detectImpactChains(
  discrepancies: Discrepancy[],
  relationships: Relationship[]
): ImpactChain[] {
  const impactChains: ImpactChain[] = [];

  for (const discrepancy of discrepancies) {
    const impactedDownstream = getAffectedDownstream(discrepancy);
    const riskLevel = assessRiskLevel(discrepancy, relationships);
    const remediationHint = generateRemediationHint(discrepancy);

    // Skip low-risk discrepancies for impact chain reporting
    if (riskLevel === 'LOW' && discrepancy.severity === 'SUGGESTION') {
      continue;
    }

    // Calculate approximate fix effort (1-10 scale)
    let fixEffort = 1;
    switch (discrepancy.discrepancyType) {
      case 'TYPE_MISMATCH':
        fixEffort = 5;
        break;
      case 'ENUM_MISMATCH':
        fixEffort = 4;
        break;
      case 'CONSTRAINT_MISMATCH':
        fixEffort = 3;
        break;
      case 'NAME_MISMATCH':
        fixEffort = 2;
        break;
      default:
        fixEffort = 1;
    }

    // Increase effort if multiple downstream systems affected
    if (impactedDownstream.length > 2) {
      fixEffort = Math.min(fixEffort + 1, 10);
    }

    impactChains.push({
      discrepancy,
      impactedDownstream,
      riskLevel,
      impactDescription: remediationHint,
      fixEffort,
    });
  }

  // Sort by risk level (CRITICAL first)
  const riskOrder: Record<RiskLevel, number> = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
  };

  impactChains.sort((a, b) => {
    const riskDiff = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    if (riskDiff !== 0) return riskDiff;
    return b.discrepancy.severity.localeCompare(a.discrepancy.severity);
  });

  return impactChains;
}

/**
 * ImpactAnalyzer class for downstream impact analysis
 */
export class ImpactAnalyzer {
  private relationships: Relationship[] = [];

  /**
   * Analyze interfaces and infer relationships
   */
  analyzeRelationships(interfaces: InterfaceDefinition[]): Relationship[] {
    this.relationships = inferRelationships(interfaces);
    return this.relationships;
  }

  /**
   * Get inferred relationships
   */
  getRelationships(): Relationship[] {
    return this.relationships;
  }

  /**
   * Detect impact chains from discrepancies
   */
  detectImpacts(discrepancies: Discrepancy[]): ImpactChain[] {
    return detectImpactChains(discrepancies, this.relationships);
  }

  /**
   * Get affected downstream systems for a discrepancy
   */
  getDownstreamImpact(discrepancy: Discrepancy): string[] {
    return getAffectedDownstream(discrepancy);
  }

  /**
   * Assess risk level for a discrepancy
   */
  evaluateRisk(discrepancy: Discrepancy): RiskLevel {
    return assessRiskLevel(discrepancy, this.relationships);
  }

  /**
   * Generate remediation hint for a discrepancy
   */
  suggestFix(discrepancy: Discrepancy): string {
    return generateRemediationHint(discrepancy);
  }
}

export default ImpactAnalyzer;
