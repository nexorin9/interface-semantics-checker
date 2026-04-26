/**
 * Comparison Engine
 * Core module for detecting discrepancies between interface definitions
 */

import type {
  InterfaceDefinition,
  FieldDefinition,
  Discrepancy,
  DiscrepancyType,
  Severity,
  SemanticMatch,
  MatchType,
  AliasMap,
  RuleConfig,
} from '../types/index.js';

import {
  StringSimilarity,
  normalizedSimilarity,
  normalizeFieldName,
  matchWithAlias,
  getAliasGroup,
} from './StringSimilarity.js';

export interface ComparisonOptions {
  rules: RuleConfig;
  aliasMap: AliasMap;
  similarityThreshold?: number;
  verbose?: boolean;
}

/**
 * Determine severity based on discrepancy type and context
 */
function determineSeverity(
  discrepancyType: DiscrepancyType,
  field1: FieldDefinition,
  field2: FieldDefinition
): Severity {
  // Check if fields are required
  const isRequired1 = field1.constraints?.required === true;
  const isRequired2 = field2.constraints?.required === true;

  // Required field mismatches are more severe
  if (isRequired1 || isRequired2) {
    if (discrepancyType === 'TYPE_MISMATCH') {
      return 'ERROR';
    }
    if (discrepancyType === 'NAME_MISMATCH') {
      return 'WARNING';
    }
  }

  // Type mismatches are always at least WARNING
  if (discrepancyType === 'TYPE_MISMATCH') {
    return 'WARNING';
  }

  // Enum mismatches are WARNING if affecting required fields
  if (discrepancyType === 'ENUM_MISMATCH') {
    return 'WARNING';
  }

  // Semantic mismatches are SUGGESTION
  if (discrepancyType === 'SEMANTIC_MISMATCH') {
    return 'SUGGESTION';
  }

  // Constraint mismatches
  if (discrepancyType === 'CONSTRAINT_MISMATCH') {
    return 'WARNING';
  }

  // Description mismatches are just suggestions
  if (discrepancyType === 'DESCRIPTION_MISMATCH') {
    return 'SUGGESTION';
  }

  return 'SUGGESTION';
}

/**
 * Generate a human-readable description for a discrepancy
 */
function generateDescription(
  discrepancyType: DiscrepancyType,
  field1: FieldDefinition,
  field2: FieldDefinition,
  semanticMatch?: SemanticMatch
): string {
  const name1 = field1.name;
  const name2 = field2.name;

  switch (discrepancyType) {
    case 'NAME_MISMATCH':
      return `字段名不一致: "${name1}" vs "${name2}"`;

    case 'TYPE_MISMATCH':
      return `数据类型不一致: ${name1} 是 ${field1.type.primitiveType}，${name2} 是 ${field2.type.primitiveType}`;

    case 'ENUM_MISMATCH': {
      const enums1 = field1.constraints?.enums || [];
      const enums2 = field2.constraints?.enums || [];
      const onlyIn1 = enums1.filter((e) => !enums2.includes(e));
      const onlyIn2 = enums2.filter((e) => !enums1.includes(e));
      const parts: string[] = [];
      if (onlyIn1.length > 0) {
        parts.push(`${name1} 专有: [${onlyIn1.join(', ')}]`);
      }
      if (onlyIn2.length > 0) {
        parts.push(`${name2} 专有: [${onlyIn2.join(', ')}]`);
      }
      return `枚举值集合不一致: ${parts.join('; ')}`;
    }

    case 'SEMANTIC_MISMATCH':
      if (semanticMatch) {
        return `语义相同但字段名不同: "${name1}" ↔ "${name2}" (相似度: ${(semanticMatch.similarity * 100).toFixed(1)}%)`;
      }
      return `字段 "${name1}" 与 "${name2}" 可能指向相同语义`;

    case 'CONSTRAINT_MISMATCH': {
      const parts: string[] = [];
      if (field1.constraints?.required !== field2.constraints?.required) {
        parts.push(
          `必填属性不同: ${name1} ${field1.constraints?.required ? '必填' : '可选'}，${name2} ${field2.constraints?.required ? '必填' : '可选'}`
        );
      }
      if (field1.constraints?.minLength !== field2.constraints?.minLength) {
        parts.push(`最小长度不同: ${name1} ${field1.constraints?.minLength ?? '无'} vs ${name2} ${field2.constraints?.minLength ?? '无'}`);
      }
      if (field1.constraints?.maxLength !== field2.constraints?.maxLength) {
        parts.push(`最大长度不同: ${name1} ${field1.constraints?.maxLength ?? '无'} vs ${name2} ${field2.constraints?.maxLength ?? '无'}`);
      }
      return `约束不一致: ${parts.join('; ')}`;
    }

    case 'DESCRIPTION_MISMATCH':
      return `描述不一致: "${name1}" 描述为"${field1.description || '(无)'}"，${name2} 描述为"${field2.description || '(无)'}"`;

    default:
      return `未知差异类型: ${discrepancyType}`;
  }
}

/**
 * ComparisonEngine - detects discrepancies between interface definitions
 */
export class ComparisonEngine {
  private options: ComparisonOptions;
  private stringSimilarity: StringSimilarity;

  constructor(options: ComparisonOptions) {
    this.options = options;
    this.stringSimilarity = new StringSimilarity(
      options.aliasMap,
      options.similarityThreshold || options.rules.similarityThreshold,
      options.rules.ambiguousThreshold
    );
  }

  /**
   * Compare field names for discrepancies
   */
  compareFieldNames(
    field1: FieldDefinition,
    field2: FieldDefinition,
    aliasMap: AliasMap
  ): Discrepancy | null {
    const name1 = field1.name;
    const name2 = field2.name;

    // Normalize and compare
    const norm1 = normalizeFieldName(name1);
    const norm2 = normalizeFieldName(name2);

    if (norm1 === norm2) {
      return null; // Exact match after normalization
    }

    // Check via alias mapping - both names should map to the same canonical
    const alias1 = matchWithAlias(name1, aliasMap);
    const alias2 = matchWithAlias(name2, aliasMap);
    if (alias1 && alias2 && alias1.canonical === alias2.canonical) {
      return null; // Same canonical name via alias
    }

    // Check similarity
    const similarity = normalizedSimilarity(norm1, norm2);

    // If they are very similar, it's a name mismatch
    if (similarity >= this.options.rules.similarityThreshold) {
      const discrepancyType: DiscrepancyType = 'NAME_MISMATCH';
      return {
        field1,
        field2,
        discrepancyType,
        severity: determineSeverity(discrepancyType, field1, field2),
        description: generateDescription(discrepancyType, field1, field2),
        affectedInterfaces: [],
      };
    }

    // If below threshold but still somewhat similar, could be semantic mismatch
    if (similarity >= this.options.rules.ambiguousThreshold) {
      const discrepancyType: DiscrepancyType = 'SEMANTIC_MISMATCH';
      const semanticMatch: SemanticMatch = {
        sourceField: field1,
        targetField: field2,
        similarity,
        matchType: 'AMBIGUOUS',
        reason: `Name similarity ${(similarity * 100).toFixed(1)}% but below threshold`,
      };
      return {
        field1,
        field2,
        discrepancyType,
        severity: determineSeverity(discrepancyType, field1, field2),
        description: generateDescription(discrepancyType, field1, field2, semanticMatch),
        affectedInterfaces: [],
        semanticMatch,
      };
    }

    // Too different to be considered related
    return null;
  }

  /**
   * Compare field types for discrepancies
   */
  compareFieldTypes(field1: FieldDefinition, field2: FieldDefinition): Discrepancy | null {
    const type1 = field1.type;
    const type2 = field2.type;

    if (type1.primitiveType === type2.primitiveType) {
      // Check array types
      if (type1.isArray !== type2.isArray) {
        return {
          field1,
          field2,
          discrepancyType: 'TYPE_MISMATCH',
          severity: determineSeverity('TYPE_MISMATCH', field1, field2),
          description: generateDescription('TYPE_MISMATCH', field1, field2),
          affectedInterfaces: [],
        };
      }
      return null;
    }

    // Check if types are compatible (e.g., integer vs number)
    const compatibleTypes: Record<string, string[]> = {
      'number': ['integer', 'number'],
      'integer': ['number', 'integer'],
      'string': ['string'],
      'boolean': ['boolean'],
      'date': ['date', 'datetime', 'time'],
      'datetime': ['date', 'datetime', 'time'],
      'time': ['date', 'datetime', 'time'],
    };

    const compat1 = compatibleTypes[type1.primitiveType] || [];
    const compat2 = compatibleTypes[type2.primitiveType] || [];

    if (compat1.includes(type2.primitiveType) || compat2.includes(type1.primitiveType)) {
      // Types are compatible but not identical - this is a SUGGESTION level
      return {
        field1,
        field2,
        discrepancyType: 'TYPE_MISMATCH',
        severity: 'SUGGESTION',
        description: generateDescription('TYPE_MISMATCH', field1, field2),
        affectedInterfaces: [],
      };
    }

    return {
      field1,
      field2,
      discrepancyType: 'TYPE_MISMATCH',
      severity: determineSeverity('TYPE_MISMATCH', field1, field2),
      description: generateDescription('TYPE_MISMATCH', field1, field2),
      affectedInterfaces: [],
    };
  }

  /**
   * Compare enumerations for discrepancies
   */
  compareEnumerations(field1: FieldDefinition, field2: FieldDefinition): Discrepancy | null {
    const enums1 = field1.constraints?.enums || [];
    const enums2 = field2.constraints?.enums || [];

    if (enums1.length === 0 && enums2.length === 0) {
      return null; // Neither has enums
    }

    if (enums1.length === 0 || enums2.length === 0) {
      // One has enums, the other doesn't
      return {
        field1,
        field2,
        discrepancyType: 'ENUM_MISMATCH',
        severity: determineSeverity('ENUM_MISMATCH', field1, field2),
        description: generateDescription('ENUM_MISMATCH', field1, field2),
        affectedInterfaces: [],
      };
    }

    // Both have enums - compare sets
    const set1 = new Set(enums1);
    const set2 = new Set(enums2);

    const onlyIn1 = enums1.filter((e) => !set2.has(e));
    const onlyIn2 = enums2.filter((e) => !set1.has(e));

    if (onlyIn1.length === 0 && onlyIn2.length === 0) {
      return null; // Exact match
    }

    // Check for subset relationship
    if (onlyIn1.length === 0) {
      // All of enums1 are in enums2 - enums2 has extra values
      return {
        field1,
        field2,
        discrepancyType: 'ENUM_MISMATCH',
        severity: 'SUGGESTION',
        description: `${field2.name} 的枚举值是 ${field1.name} 的超集（多出: [${onlyIn2.join(', ')}]）`,
        affectedInterfaces: [],
      };
    }

    if (onlyIn2.length === 0) {
      // All of enums2 are in enums1 - enums1 has extra values
      return {
        field1,
        field2,
        discrepancyType: 'ENUM_MISMATCH',
        severity: 'SUGGESTION',
        description: `${field1.name} 的枚举值是 ${field2.name} 的超集（多出: [${onlyIn1.join(', ')}]）`,
        affectedInterfaces: [],
      };
    }

    // Partial overlap
    return {
      field1,
      field2,
      discrepancyType: 'ENUM_MISMATCH',
      severity: determineSeverity('ENUM_MISMATCH', field1, field2),
      description: generateDescription('ENUM_MISMATCH', field1, field2),
      affectedInterfaces: [],
    };
  }

  /**
   * Compare descriptions for discrepancies
   */
  compareDescriptions(field1: FieldDefinition, field2: FieldDefinition): Discrepancy | null {
    const desc1 = field1.description || '';
    const desc2 = field2.description || '';

    if (!desc1 || !desc2) {
      return null; // At least one has no description
    }

    if (desc1 === desc2) {
      return null; // Exact match
    }

    // Check if descriptions are similar (might indicate same semantic meaning)
    const similarity = normalizedSimilarity(
      normalizeFieldName(desc1),
      normalizeFieldName(desc2)
    );

    if (similarity < 0.5) {
      // Very different descriptions - likely different semantics
      return {
        field1,
        field2,
        discrepancyType: 'DESCRIPTION_MISMATCH',
        severity: 'SUGGESTION',
        description: generateDescription('DESCRIPTION_MISMATCH', field1, field2),
        affectedInterfaces: [],
      };
    }

    // Descriptions are somewhat similar but not identical
    return {
      field1,
      field2,
      discrepancyType: 'DESCRIPTION_MISMATCH',
      severity: 'SUGGESTION',
      description: `描述相似但不完全一致: "${desc1}" ↔ "${desc2}"`,
      affectedInterfaces: [],
    };
  }

  /**
   * Compare constraints for discrepancies
   */
  compareConstraints(field1: FieldDefinition, field2: FieldDefinition): Discrepancy | null {
    const c1 = field1.constraints;
    const c2 = field2.constraints;

    if (!c1 && !c2) {
      return null;
    }

    const differences: string[] = [];

    if (c1?.required !== c2?.required) {
      differences.push(
        `必填: ${field1.name} ${c1?.required ? '必填' : '可选'}，${field2.name} ${c2?.required ? '必填' : '可选'}`
      );
    }

    if (c1?.minLength !== c2?.minLength) {
      differences.push(
        `最小长度: ${field1.name} ${c1?.minLength ?? '无'} vs ${field2.name} ${c2?.minLength ?? '无'}`
      );
    }

    if (c1?.maxLength !== c2?.maxLength) {
      differences.push(
        `最大长度: ${field1.name} ${c1?.maxLength ?? '无'} vs ${field2.name} ${c2?.maxLength ?? '无'}`
      );
    }

    if (c1?.min !== c2?.min) {
      differences.push(
        `最小值: ${field1.name} ${c1?.min ?? '无'} vs ${field2.name} ${c2?.min ?? '无'}`
      );
    }

    if (c1?.max !== c2?.max) {
      differences.push(
        `最大值: ${field1.name} ${c1?.max ?? '无'} vs ${field2.name} ${c2?.max ?? '无'}`
      );
    }

    if (differences.length === 0) {
      return null;
    }

    return {
      field1,
      field2,
      discrepancyType: 'CONSTRAINT_MISMATCH',
      severity: determineSeverity('CONSTRAINT_MISMATCH', field1, field2),
      description: `约束不一致: ${differences.join('; ')}`,
      affectedInterfaces: [],
    };
  }

  /**
   * Find semantic matches between two interfaces
   */
  findSemanticMatches(
    iface1: InterfaceDefinition,
    iface2: InterfaceDefinition,
    aliasMap: AliasMap
  ): SemanticMatch[] {
    const matches: SemanticMatch[] = [];

    for (const field1 of iface1.fields) {
      // Get the alias group for field1.name (all equivalent names including canonical)
      const aliasGroup = getAliasGroup(field1.name, aliasMap);
      const field1Normalized = normalizeFieldName(field1.name);

      // Try to find a matching field in iface2
      let matchedField: FieldDefinition | undefined;
      let matchType: MatchType = 'NONE';
      let reason = '';

      // Check if any field in iface2 matches via alias group
      if (aliasGroup) {
        const aliasGroupNormalized = new Set(aliasGroup.map((n) => normalizeFieldName(n)));
        matchedField = iface2.fields.find((f) => {
          const fNormalized = normalizeFieldName(f.name);
          return aliasGroupNormalized.has(fNormalized);
        });

        if (matchedField) {
          matchType = 'EXACT';
          reason = `Matched via alias group: ${field1.name} -> ${matchedField.name}`;
        }
      }

      // If no alias match, try direct name match (after normalization)
      if (!matchedField) {
        const directMatch = iface2.fields.find(
          (f) => normalizeFieldName(f.name) === field1Normalized
        );
        if (directMatch) {
          matchedField = directMatch;
          matchType = 'EXACT';
          reason = `Direct name match: ${field1.name}`;
        }
      }

      // If still no match, try string similarity
      if (!matchedField) {
        const candidates = iface2.fields.filter((f) => {
          // Exclude already matched fields
          return !matches.some(
            (m) => m.targetField.name === f.name && m.sourceField.name === field1.name
          );
        });

        const bestMatch = this.stringSimilarity.findBestMatch(field1.name, candidates);

        if (bestMatch) {
          matchedField = bestMatch.field;
          matchType = bestMatch.matchType;
          reason = bestMatch.reason;
        }
      }

      if (matchedField) {
        matches.push({
          sourceField: field1,
          targetField: matchedField,
          similarity: matchType === 'EXACT' ? 1.0 : this.stringSimilarity.calculateSimilarity(field1.name, matchedField.name),
          matchType,
          reason,
        });
      } else {
        // No match found - mark as NONE
        matches.push({
          sourceField: field1,
          targetField: field1, // Self-reference marker (shouldn't be used in discrepancy detection)
          similarity: 0,
          matchType: 'NONE',
          reason: `No matching field found for ${field1.name}`,
        });
      }
    }

    return matches;
  }

  /**
   * Detect all discrepancies between multiple interfaces
   */
  detectDiscrepancies(interfaces: InterfaceDefinition[]): Discrepancy[] {
    const discrepancies: Discrepancy[] = [];
    const checkedPairs = new Set<string>();

    // Compare each pair of interfaces
    for (let i = 0; i < interfaces.length; i++) {
      for (let j = i + 1; j < interfaces.length; j++) {
        const iface1 = interfaces[i];
        const iface2 = interfaces[j];
        const pairKey = `${iface1.id}:${iface2.id}`;

        if (checkedPairs.has(pairKey)) {
          continue;
        }
        checkedPairs.add(pairKey);

        // Find semantic matches between this pair
        const matches = this.findSemanticMatches(iface1, iface2, this.options.aliasMap);

        // For each match, detect discrepancies
        for (const match of matches) {
          // Skip if no match or self-reference
          if (match.matchType === 'NONE') {
            continue;
          }

          const field1 = match.sourceField;
          const field2 = match.targetField;

          // Safety check: skip self-references
          if (field1 === field2) {
            continue;
          }

          const matchInterfaceNames = [iface1.name, iface2.name];

          // Check name mismatch (only if names are different)
          if (this.options.rules.enableNameMismatch) {
            const nameDiscrepancy = this.compareFieldNames(
              field1,
              field2,
              this.options.aliasMap
            );
            if (nameDiscrepancy) {
              nameDiscrepancy.affectedInterfaces = matchInterfaceNames;
              discrepancies.push(nameDiscrepancy);
            }
          }

          // Check type mismatch
          if (this.options.rules.enableTypeMismatch) {
            const typeDiscrepancy = this.compareFieldTypes(field1, field2);
            if (typeDiscrepancy) {
              typeDiscrepancy.affectedInterfaces = matchInterfaceNames;
              discrepancies.push(typeDiscrepancy);
            }
          }

          // Check enum mismatch
          if (this.options.rules.enableEnumMismatch) {
            const enumDiscrepancy = this.compareEnumerations(field1, field2);
            if (enumDiscrepancy) {
              enumDiscrepancy.affectedInterfaces = matchInterfaceNames;
              discrepancies.push(enumDiscrepancy);
            }
          }

          // Check description mismatch
          if (this.options.rules.enableSemanticMismatch) {
            const descDiscrepancy = this.compareDescriptions(field1, field2);
            if (descDiscrepancy) {
              descDiscrepancy.affectedInterfaces = matchInterfaceNames;
              discrepancies.push(descDiscrepancy);
            }
          }

          // Check constraint mismatch
          const constraintDiscrepancy = this.compareConstraints(field1, field2);
          if (constraintDiscrepancy) {
            constraintDiscrepancy.affectedInterfaces = matchInterfaceNames;
            discrepancies.push(constraintDiscrepancy);
          }
        }
      }
    }

    return discrepancies;
  }

  /**
   * Get field matches between two specific interfaces
   */
  getMatchesBetweenInterfaces(
    iface1: InterfaceDefinition,
    iface2: InterfaceDefinition
  ): SemanticMatch[] {
    return this.findSemanticMatches(iface1, iface2, this.options.aliasMap);
  }
}

export default ComparisonEngine;
