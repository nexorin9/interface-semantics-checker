/**
 * FixSuggestionGenerator
 * Generates fix suggestions for detected discrepancies
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import type {
  Discrepancy,
  FieldMapping,
  TypeConversion,
  EnumMapping,
  DiscrepancyFixSuggestion,
  FixReport,
  FieldDefinition,
} from '../types/index.js';

/**
 * Mapping direction based on discrepancy context
 */
type MappingDirection = 'source_to_target' | 'target_to_source' | 'bidirectional';

/**
 * FixSuggestionGenerator - generates actionable fix suggestions for discrepancies
 */
export class FixSuggestionGenerator {
  /**
   * Generate a field mapping suggestion for a discrepancy
   */
  suggestFieldMapping(discrepancy: Discrepancy): FieldMapping {
    const { field1, field2 } = discrepancy;
    const direction = this.determineMappingDirection(discrepancy);

    return {
      sourceField: field1.name,
      targetField: field2.name,
      mappingDirection: direction,
      confidence: this.calculateMappingConfidence(discrepancy),
    };
  }

  /**
   * Determine the best mapping direction based on discrepancy type
   */
  private determineMappingDirection(discrepancy: Discrepancy): MappingDirection {
    const { discrepancyType, field1, field2 } = discrepancy;

    // For name mismatches, prefer the more standard/canonical name as target
    if (discrepancyType === 'NAME_MISMATCH' || discrepancyType === 'SEMANTIC_MISMATCH') {
      // If field1 is the "correct" format (e.g., camelCase), map to it
      if (this.isMoreCanonical(field1.name, field2.name)) {
        return 'target_to_source'; // field2 maps to field1
      } else {
        return 'source_to_target'; // field1 maps to field2
      }
    }

    return 'bidirectional';
  }

  /**
   * Check if name1 is more canonical than name2
   * Canonical: camelCase > snake_case > PascalCase > kebab-case
   */
  private isMoreCanonical(name1: string, name2: string): boolean {
    // camelCase is generally preferred in code
    const isCamelCase1 = /^[a-z][a-zA-Z0-9]*$/.test(name1);
    const isCamelCase2 = /^[a-z][a-zA-Z0-9]*$/.test(name2);

    if (isCamelCase1 && !isCamelCase2) return true;
    if (!isCamelCase1 && isCamelCase2) return false;

    // snake_case check
    const isSnakeCase1 = /^[a-z][a-z0-9_]*$/.test(name1);
    const isSnakeCase2 = /^[a-z][a-z0-9_]*$/.test(name2);

    if (isSnakeCase1 && !isSnakeCase2) return true;
    if (!isSnakeCase1 && isSnakeCase2) return false;

    // Default: shorter name is more canonical
    return name1.length <= name2.length;
  }

  /**
   * Calculate confidence score for the field mapping
   */
  private calculateMappingConfidence(discrepancy: Discrepancy): number {
    const { discrepancyType, semanticMatch } = discrepancy;

    if (semanticMatch) {
      return semanticMatch.similarity;
    }

    switch (discrepancyType) {
      case 'NAME_MISMATCH':
        return 0.7;
      case 'TYPE_MISMATCH':
        return 0.6;
      case 'ENUM_MISMATCH':
        return 0.8;
      case 'SEMANTIC_MISMATCH':
        return 0.5;
      default:
        return 0.5;
    }
  }

  /**
   * Generate type conversion suggestion
   */
  suggestTypeConversion(sourceField: FieldDefinition, targetField: FieldDefinition): TypeConversion {
    const { type: sourceType } = sourceField;
    const { type: targetType } = targetField;

    const conversionCode = this.generateConversionCode(sourceType, targetType, sourceField.name);

    return {
      sourceType: sourceType,
      targetType: targetType,
      conversionCode,
    };
  }

  /**
   * Generate conversion code for type transformation
   */
  private generateConversionCode(
    sourceType: FieldDefinition['type'],
    targetType: FieldDefinition['type'],
    fieldName: string
  ): string {
    const sourcePrimitive = sourceType.primitiveType;
    const targetPrimitive = targetType.primitiveType;

    // Handle string to number conversion
    if (sourcePrimitive === 'string' && (targetPrimitive === 'number' || targetPrimitive === 'integer')) {
      return `// ${fieldName}: string -> ${targetPrimitive}
function parse${this.capitalize(fieldName)}(value: string): ${targetPrimitive} {
  const parsed = ${targetPrimitive === 'integer' ? 'parseInt' : 'parseFloat'}(value, 10);
  if (isNaN(parsed)) {
    throw new Error('Invalid ${fieldName}: cannot parse "${targetPrimitive}" from string');
  }
  return parsed;
}

// Usage: const ${fieldName} = parse${this.capitalize(fieldName)}(source.${fieldName});`;
    }

    // Handle number to string conversion
    if ((sourcePrimitive === 'number' || sourcePrimitive === 'integer') && targetPrimitive === 'string') {
      return `// ${fieldName}: ${sourcePrimitive} -> string
function stringify${this.capitalize(fieldName)}(value: ${sourcePrimitive}): string {
  return String(value);
}

// Usage: const ${fieldName} = stringify${this.capitalize(fieldName)}(source.${fieldName});`;
    }

    // Handle date/string conversions
    if (sourcePrimitive === 'date' && targetPrimitive === 'datetime') {
      return `// ${fieldName}: date -> datetime
function toDatetime${this.capitalize(fieldName)}(value: Date): string {
  return value.toISOString();
}

// Usage: const ${fieldName} = toDatetime${this.capitalize(fieldName)}(new Date(source.${fieldName}));`;
    }

    if (sourcePrimitive === 'datetime' && targetPrimitive === 'date') {
      return `// ${fieldName}: datetime -> date
function toDate${this.capitalize(fieldName)}(value: string): Date {
  return new Date(value);
}

// Usage: const ${fieldName} = toDate${this.capitalize(fieldName)}(source.${fieldName});`;
    }

    // Handle boolean conversions
    if (sourcePrimitive === 'string' && targetPrimitive === 'boolean') {
      return `// ${fieldName}: string -> boolean
function parse${this.capitalize(fieldName)}(value: string): boolean {
  const lower = value.toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(lower)) return true;
  if (['false', '0', 'no', 'n'].includes(lower)) return false;
  throw new Error('Invalid ${fieldName}: cannot parse boolean from "\${value}"');
}

// Usage: const ${fieldName} = parse${this.capitalize(fieldName)}(source.${fieldName});`;
    }

    if (sourcePrimitive === 'number' && targetPrimitive === 'boolean') {
      return `// ${fieldName}: number -> boolean
function toBoolean${this.capitalize(fieldName)}(value: number): boolean {
  return value !== 0;
}

// Usage: const ${fieldName} = toBoolean${this.capitalize(fieldName)}(source.${fieldName});`;
    }

    // Handle array conversions
    if (sourceType.isArray !== targetType.isArray) {
      if (sourceType.isArray && !targetType.isArray) {
        return `// ${fieldName}: array -> single value
function unwrap${this.capitalize(fieldName)}(arr: unknown[]): unknown {
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('${fieldName}: expected non-empty array');
  }
  return arr[0]; // Take first element
}

// Usage: const ${fieldName} = unwrap${this.capitalize(fieldName)}(source.${fieldName});`;
      } else {
        return `// ${fieldName}: single value -> array
function wrap${this.capitalize(fieldName)}(value: unknown): unknown[] {
  return [value];
}

// Usage: const ${fieldName} = wrap${this.capitalize(fieldName)}(source.${fieldName});`;
      }
    }

    // No conversion needed (same type)
    return `// ${fieldName}: ${sourcePrimitive} -> ${targetPrimitive}
// No conversion needed - types are compatible
const ${fieldName} = source.${fieldName};`;
  }

  /**
   * Capitalize first letter
   */
  private capitalize(str: string): string {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Generate enum mapping suggestion
   */
  suggestEnumMapping(field1: FieldDefinition, field2: FieldDefinition): EnumMapping {
    const enums1 = field1.constraints?.enums || [];
    const enums2 = field2.constraints?.enums || [];

    const mappings: Array<{ source: string; target: string }> = [];
    const unmappedSource: string[] = [];
    const unmappedTarget: string[] = [];

    // Find exact matches
    for (const e1 of enums1) {
      const normalizedE1 = this.normalizeEnumValue(e1);
      let found = false;

      for (const e2 of enums2) {
        const normalizedE2 = this.normalizeEnumValue(e2);
        if (normalizedE1 === normalizedE2) {
          mappings.push({ source: e1, target: e2 });
          found = true;
          break;
        }
      }

      if (!found) {
        unmappedSource.push(e1);
      }
    }

    // Find unmapped target values
    for (const e2 of enums2) {
      const hasMapping = mappings.some((m) => m.target === e2);
      if (!hasMapping) {
        unmappedTarget.push(e2);
      }
    }

    return {
      sourceEnum: enums1,
      targetEnum: enums2,
      mappings,
      unmappedSource,
      unmappedTarget,
    };
  }

  /**
   * Normalize enum value for comparison
   */
  private normalizeEnumValue(value: string): string {
    return value.toLowerCase().replace(/[_\-\s]/g, '');
  }

  /**
   * Generate fix instructions in markdown format
   */
  private generateFixInstructions(discrepancy: Discrepancy): string {
    const { discrepancyType, field1, field2, severity } = discrepancy;
    const severityBadge = this.getSeverityBadge(severity);

    let instructions = `# 修复建议: ${field1.name} ↔ ${field2.name}\n\n`;
    instructions += `**差异类型**: ${discrepancyType} ${severityBadge}\n\n`;
    instructions += `**严重程度**: ${severity}\n\n`;
    instructions += `---\n\n`;

    switch (discrepancyType) {
      case 'NAME_MISMATCH':
        instructions += this.generateNameMismatchInstructions(field1, field2);
        break;
      case 'TYPE_MISMATCH':
        instructions += this.generateTypeMismatchInstructions(field1, field2);
        break;
      case 'ENUM_MISMATCH':
        instructions += this.generateEnumMismatchInstructions(field1, field2);
        break;
      case 'SEMANTIC_MISMATCH':
        instructions += this.generateSemanticMismatchInstructions(field1, field2);
        break;
      case 'CONSTRAINT_MISMATCH':
        instructions += this.generateConstraintMismatchInstructions(field1, field2);
        break;
      default:
        instructions += this.generateGenericInstructions(field1, field2);
    }

    return instructions;
  }

  /**
   * Generate markdown badge for severity
   */
  private getSeverityBadge(severity: string): string {
    switch (severity) {
      case 'ERROR':
        return '🔴 ERROR';
      case 'WARNING':
        return '🟡 WARNING';
      default:
        return '⚪ SUGGESTION';
    }
  }

  /**
   * Generate instructions for name mismatch
   */
  private generateNameMismatchInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    let md = `## 字段名不一致\n\n`;
    md += `| 系统 | 字段名 | 数据类型 |\n`;
    md += `|------|--------|----------|\n`;
    md += `| ${field1.annotations?.description || '系统A'} | \`${field1.name}\` | ${field1.type.primitiveType} |\n`;
    md += `| ${field2.annotations?.description || '系统B'} | \`${field2.name}\` | ${field2.type.primitiveType} |\n\n`;

    md += `### 建议修复方案\n\n`;
    md += `**推荐**: 统一字段命名规范，建议采用以下映射关系:\n\n`;
    md += `- \`${field1.name}\` → \`${field2.name}\`\n`;
    md += `- 或建立字段别名映射表\n\n`;

    md += `### SQL 迁移脚本参考\n\n`;
    md += `\`\`\`sql\n`;
    md += `-- 重命名字段（根据实际数据库类型选择）\n`;
    md += `-- MySQL:\n`;
    md += `-- ALTER TABLE your_table CHANGE ${field1.name} ${field2.name} ${field1.type.primitiveType};\n\n`;
    md += `-- PostgreSQL:\n`;
    md += `-- ALTER TABLE your_table RENAME COLUMN ${field1.name} TO ${field2.name};\n`;
    md += `\`\`\`\n\n`;

    return md;
  }

  /**
   * Generate instructions for type mismatch
   */
  private generateTypeMismatchInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    let md = `## 数据类型不一致\n\n`;
    md += `| 系统 | 字段名 | 数据类型 | 是否数组 |\n`;
    md += `|------|--------|----------|----------|\n`;
    md += `| 系统A | \`${field1.name}\` | ${field1.type.primitiveType} | ${field1.type.isArray ? '是' : '否'} |\n`;
    md += `| 系统B | \`${field2.name}\` | ${field2.type.primitiveType} | ${field2.type.isArray ? '是' : '否'} |\n\n`;

    md += `### 建议修复方案\n\n`;
    md += `**推荐**: 类型转换函数（JavaScript/TypeScript）:\n\n`;
    md += `\`\`\`typescript\n`;
    md += this.suggestTypeConversion(field1, field2).conversionCode;
    md += `\n\`\`\`\n\n`;

    return md;
  }

  /**
   * Generate instructions for enum mismatch
   */
  private generateEnumMismatchInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    const enumMapping = this.suggestEnumMapping(field1, field2);

    let md = `## 枚举值不一致\n\n`;
    md += `| 来源枚举值 | 目标枚举值 |\n`;
    md += `|-----------|------------|\n`;
    for (const mapping of enumMapping.mappings) {
      md += `| \`${mapping.source}\` | \`${mapping.target}\` |\n`;
    }

    if (enumMapping.unmappedSource.length > 0) {
      md += `\n**来源专有值** (需处理):\n`;
      for (const v of enumMapping.unmappedSource) {
        md += `- \`${v}\`\n`;
      }
    }

    if (enumMapping.unmappedTarget.length > 0) {
      md += `\n**目标专有值** (需处理):\n`;
      for (const v of enumMapping.unmappedTarget) {
        md += `- \`${v}\`\n`;
      }
    }

    md += `\n### 建议修复方案\n\n`;
    md += `**枚举值映射表**:\n\n`;
    md += `\`\`\`javascript\n`;
    md += `const ${field1.name}To${field2.name}Mapping = {\n`;
    for (const mapping of enumMapping.mappings) {
      md += `  '${mapping.source}': '${mapping.target}',\n`;
    }
    md += `};\n\n`;
    md += `// 转换函数\n`;
    md += `function map${this.capitalize(field1.name)}(value) {\n`;
    md += `  return ${field1.name}To${field2.name}Mapping[value] ?? value; // 未映射时保留原值\n`;
    md += `}\n`;
    md += `\`\`\`\n\n`;

    return md;
  }

  /**
   * Generate instructions for semantic mismatch
   */
  private generateSemanticMismatchInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    let md = `## 语义相似但字段名不同\n\n`;
    md += `这两个字段可能指向相同的业务语义，但使用了不同的命名:\n\n`;
    md += `- 系统A: \`${field1.name}\` (${field1.description || '无描述'})\n`;
    md += `- 系统B: \`${field2.name}\` (${field2.description || '无描述'})\n\n`;

    md += `### 建议修复方案\n\n`;
    md += `1. 确认两个字段的业务语义是否相同\n`;
    md += `2. 如相同，建议统一字段命名\n`;
    md += `3. 如不同，建议在文档中明确区分\n\n`;

    return md;
  }

  /**
   * Generate instructions for constraint mismatch
   */
  private generateConstraintMismatchInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    let md = `## 约束条件不一致\n\n`;
    md += `| 约束项 | ${field1.name} | ${field2.name} |\n`;
    md += `|--------|---------------|---------------|\n`;

    const c1 = field1.constraints;
    const c2 = field2.constraints;

    if (c1?.required !== c2?.required) {
      md += `| 必填 | ${c1?.required ? '是' : '否'} | ${c2?.required ? '是' : '否'} |\n`;
    }
    if (c1?.minLength !== c2?.minLength) {
      md += `| 最小长度 | ${c1?.minLength ?? '无'} | ${c2?.minLength ?? '无'} |\n`;
    }
    if (c1?.maxLength !== c2?.maxLength) {
      md += `| 最大长度 | ${c1?.maxLength ?? '无'} | ${c2?.maxLength ?? '无'} |\n`;
    }
    if (c1?.min !== c2?.min) {
      md += `| 最小值 | ${c1?.min ?? '无'} | ${c2?.min ?? '无'} |\n`;
    }
    if (c1?.max !== c2?.max) {
      md += `| 最大值 | ${c1?.max ?? '无'} | ${c2?.max ?? '无'} |\n`;
    }

    md += `\n### 建议修复方案\n\n`;
    md += `**推荐**: 采用更严格的约束条件，确保数据质量:\n`;
    md += `- 必填字段: 两边均应标记为必填\n`;
    md += `- 长度限制: 采用两边约束的并集（更宽松）或交集（更严格）\n\n`;

    return md;
  }

  /**
   * Generate generic instructions
   */
  private generateGenericInstructions(field1: FieldDefinition, field2: FieldDefinition): string {
    return `## 差异详情\n\n请人工审核以下差异:\n\n- 字段1: \`${field1.name}\` (${field1.type.primitiveType})\n- 字段2: \`${field2.name}\` (${field2.type.primitiveType})\n\n建议联系相关系统负责人确认业务语义是否一致。\n\n`;
  }

  /**
   * Generate complete fix suggestion for a discrepancy
   */
  generateFixSuggestion(discrepancy: Discrepancy): DiscrepancyFixSuggestion {
    const { discrepancyType, field1, field2 } = discrepancy;

    const suggestion: DiscrepancyFixSuggestion = {
      discrepancy,
      fixInstructions: this.generateFixInstructions(discrepancy),
    };

    // Add type-specific suggestions
    if (discrepancyType === 'NAME_MISMATCH' || discrepancyType === 'SEMANTIC_MISMATCH') {
      suggestion.fieldMapping = this.suggestFieldMapping(discrepancy);
    }

    if (discrepancyType === 'TYPE_MISMATCH') {
      suggestion.typeConversion = this.suggestTypeConversion(field1, field2);
    }

    if (discrepancyType === 'ENUM_MISMATCH') {
      suggestion.enumMapping = this.suggestEnumMapping(field1, field2);
    }

    return suggestion;
  }

  /**
   * Generate complete fix report for all discrepancies
   */
  generateFixReport(discrepancies: Discrepancy[]): FixReport {
    const suggestions = discrepancies.map((d) => this.generateFixSuggestion(d));

    // Calculate total estimated effort (relative units)
    const totalEstimatedEffort = suggestions.reduce((total, suggestion) => {
      return total + this.estimateFixEffort(suggestion);
    }, 0);

    return {
      suggestions,
      totalEstimatedEffort,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Estimate fix effort for a suggestion (relative units)
   */
  private estimateFixEffort(suggestion: DiscrepancyFixSuggestion): number {
    const { discrepancyType } = suggestion.discrepancy;

    switch (discrepancyType) {
      case 'NAME_MISMATCH':
        return 3; // Field rename - moderate effort
      case 'TYPE_MISMATCH':
        return 5; // Type conversion - higher effort
      case 'ENUM_MISMATCH':
        return 4; // Enum mapping - moderate-high effort
      case 'SEMANTIC_MISMATCH':
        return 2; // Documentation update - low effort
      case 'CONSTRAINT_MISMATCH':
        return 3; // Constraint change - moderate
      default:
        return 1; // Generic - minimal
    }
  }

  /**
   * Export fix suggestions to file
   */
  async exportFixSuggestions(
    fixReport: FixReport,
    outputPath: string,
    format: 'markdown' | 'json' | 'sql'
  ): Promise<string> {
    let content: string;
    let extension: string;

    switch (format) {
      case 'markdown':
        content = this.generateMarkdownReport(fixReport);
        extension = 'md';
        break;
      case 'json':
        content = JSON.stringify(fixReport, null, 2);
        extension = 'json';
        break;
      case 'sql':
        content = this.generateSqlMigrations(fixReport);
        extension = 'sql';
        break;
      default:
        throw new Error(`Unsupported format: ${format}`);
    }

    const fullPath = outputPath.endsWith(`.${extension}`)
      ? outputPath
      : `${outputPath}.${extension}`;

    const outputDir = path.dirname(fullPath);
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(fullPath, content, 'utf-8');

    return fullPath;
  }

  /**
   * Generate markdown report from fix report
   */
  private generateMarkdownReport(fixReport: FixReport): string {
    let md = `# 接口语义差异修复建议报告\n\n`;
    md += `**生成时间**: ${fixReport.generatedAt}\n`;
    md += `**差异数量**: ${fixReport.suggestions.length}\n`;
    md += `**预计总工作量**: ${fixReport.totalEstimatedEffort} (相对单位)\n\n`;

    md += `---\n\n`;

    // Group by severity
    const bySeverity = {
      ERROR: fixReport.suggestions.filter((s) => s.discrepancy.severity === 'ERROR'),
      WARNING: fixReport.suggestions.filter((s) => s.discrepancy.severity === 'WARNING'),
      SUGGESTION: fixReport.suggestions.filter((s) => s.discrepancy.severity === 'SUGGESTION'),
    };

    for (const [severity, suggestions] of Object.entries(bySeverity)) {
      if (suggestions.length === 0) continue;

      const emoji = severity === 'ERROR' ? '🔴' : severity === 'WARNING' ? '🟡' : '⚪';
      md += `## ${emoji} ${severity} (${suggestions.length} 项)\n\n`;

      for (const suggestion of suggestions) {
        md += suggestion.fixInstructions;
        md += `\n---\n\n`;
      }
    }

    return md;
  }

  /**
   * Generate SQL migration scripts from fix report
   */
  private generateSqlMigrations(fixReport: FixReport): string {
    let sql = `-- Interface Semantics Discrepancy Fix Migrations\n`;
    sql += `-- Generated: ${fixReport.generatedAt}\n\n`;

    const nameMismatches = fixReport.suggestions.filter(
      (s) => s.discrepancy.discrepancyType === 'NAME_MISMATCH'
    );

    if (nameMismatches.length > 0) {
      sql += `-- ==========================================\n`;
      sql += `-- Field Renames\n`;
      sql += `-- ==========================================\n\n`;

      for (const suggestion of nameMismatches) {
        const { field1, field2 } = suggestion.discrepancy;
        if (suggestion.fieldMapping) {
          sql += `-- ${field1.name} -> ${field2.name}\n`;
          sql += `-- Confidence: ${(suggestion.fieldMapping.confidence * 100).toFixed(1)}%\n`;
          sql += `-- TODO: Uncomment appropriate dialect\n\n`;
          sql += `-- MySQL:\n`;
          sql += `-- ALTER TABLE your_table CHANGE ${field1.name} ${field2.name} ${field1.type.primitiveType};\n\n`;
          sql += `-- PostgreSQL:\n`;
          sql += `-- ALTER TABLE your_table RENAME COLUMN ${field1.name} TO ${field2.name};\n\n`;
        }
      }
    }

    const typeMismatches = fixReport.suggestions.filter(
      (s) => s.discrepancy.discrepancyType === 'TYPE_MISMATCH'
    );

    if (typeMismatches.length > 0) {
      sql += `-- ==========================================\n`;
      sql += `-- Type Conversions\n`;
      sql += `-- ==========================================\n\n`;

      for (const suggestion of typeMismatches) {
        const { field1, field2 } = suggestion.discrepancy;
        sql += `-- ${field1.name} (${field1.type.primitiveType}) -> ${field2.name} (${field2.type.primitiveType})\n`;
        sql += `-- Run application-level conversion\n\n`;
      }
    }

    return sql;
  }
}

export default FixSuggestionGenerator;