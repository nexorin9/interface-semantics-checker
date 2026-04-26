/**
 * JSON Schema Parser - Parses OpenAPI/JSON Schema interface definitions
 * Extracts schema/definitions/properties information
 * Outputs standardized InterfaceDefinition objects
 */

import type {
  InterfaceDefinition,
  FieldDefinition,
  TypeDescriptor,
  PrimitiveType,
  FieldConstraints,
} from '../../types/index.js';

export class JsonSchemaParser {
  /**
   * Check if content can be parsed as JSON Schema
   */
  canParse(content: string): boolean {
    try {
      const parsed = JSON.parse(content);
      // JSON Schema typically has $schema, definitions/defs, or properties
      // Also handle OpenAPI specs (openapi or swagger field)
      return !!(
        parsed.$schema ||
        parsed.$id ||
        parsed.openapi ||
        parsed.swagger ||
        parsed.definitions ||
        parsed.$defs ||
        (parsed.type === 'object' && parsed.properties) ||
        (parsed.type === 'array' && parsed.items)
      );
    } catch {
      return false;
    }
  }

  /**
   * Parse JSON Schema content into InterfaceDefinition array
   */
  parse(jsonContent: object, fileName?: string): InterfaceDefinition[] {
    const interfaces: InterfaceDefinition[] = [];

    // Handle OpenAPI format
    if (this.isOpenApiSpec(jsonContent)) {
      const paths = (jsonContent as any).paths || {};
      for (const [path, methods] of Object.entries(paths)) {
        const methodObj = methods as Record<string, any>;
        for (const [method, operation] of Object.entries(methodObj)) {
          if (typeof operation === 'object' && operation !== null) {
            const iface = this.convertPathToInterface(path, method, operation, fileName);
            if (iface) {
              interfaces.push(iface);
            }
          }
        }
      }
      // Also parse components/schemas
      const schemas = (jsonContent as any).components?.schemas || (jsonContent as any).definitions || {};
      for (const [name, schema] of Object.entries(schemas)) {
        const iface = this.convertSchemaToInterface(name, schema as object, fileName);
        if (iface) {
          interfaces.push(iface);
        }
      }
    } else {
      // Standalone JSON Schema
      // Handle definitions or $defs
      const defs = (jsonContent as any).definitions || (jsonContent as any).$defs || {};
      for (const [name, schema] of Object.entries(defs)) {
        const iface = this.convertSchemaToInterface(name, schema as object, fileName);
        if (iface) {
          interfaces.push(iface);
        }
      }

      // Handle root-level schema as a single interface
      const jsonContentAny = jsonContent as any;
      if (jsonContentAny.type === 'object' && jsonContentAny.properties) {
        const iface = this.convertSchemaToInterface(
          this.extractNameFromFileName(fileName) || 'RootSchema',
          jsonContent,
          fileName
        );
        if (iface) {
          interfaces.push(iface);
        }
      }
    }

    return interfaces;
  }

  /**
   * Check if content is an OpenAPI specification
   */
  private isOpenApiSpec(content: any): boolean {
    return !!(content.openapi || content.swagger);
  }

  /**
   * Convert OpenAPI path+operation to InterfaceDefinition
   */
  private convertPathToInterface(
    path: string,
    method: string,
    operation: any,
    sourceName?: string
  ): InterfaceDefinition | null {
    const operationId = operation.operationId || `${method}_${path}`.replace(/[^a-zA-Z0-9]/g, '_');
    const summary = operation.summary || operation.description || `${method.toUpperCase()} ${path}`;

    const fields: FieldDefinition[] = [];

    // Extract request body fields
    if (operation.requestBody) {
      const requestFields = this.extractFieldsFromSchema(operation.requestBody, 'request');
      fields.push(...requestFields);
    }

    // Extract response fields
    const responses = operation.responses || {};
    for (const [statusCode, response] of Object.entries(responses)) {
      const responseFields = this.extractFieldsFromSchema(response as object, `response_${statusCode}`);
      fields.push(...responseFields);
    }

    return {
      id: this.generateId(operationId),
      name: operationId,
      system: sourceName || this.inferSystem(operationId),
      version: '1.0',
      type: 'JSON_SCHEMA',
      fields,
      sourceFile: undefined,
      metadata: {
        path,
        method,
        summary,
      },
    };
  }

  /**
   * Convert JSON Schema to InterfaceDefinition
   */
  private convertSchemaToInterface(
    name: string,
    schema: object,
    sourceName?: string
  ): InterfaceDefinition | null {
    if (!schema || typeof schema !== 'object') return null;

    const schemaObj = schema as Record<string, any>;
    const fields = this.extractFieldsFromSchema(schemaObj, '');

    return {
      id: this.generateId(name),
      name,
      system: sourceName || this.inferSystem(name),
      version: schemaObj.version || '1.0',
      type: 'JSON_SCHEMA',
      fields,
      sourceFile: undefined,
      metadata: {
        description: schemaObj.description || '',
        title: schemaObj.title || name,
      },
    };
  }

  /**
   * Extract fields from JSON Schema recursively
   */
  extractFieldsFromSchema(schema: any, path: string, visited?: Set<string>): FieldDefinition[] {
    if (!schema || typeof schema !== 'object') return [];

    const fields: FieldDefinition[] = [];
    const visitedSet = visited || new Set<string>();

    // Prevent infinite recursion
    const schemaId = schema.$id || schema.title || schema.$ref || path;
    if (visitedSet.has(schemaId)) return [];
    visitedSet.add(schemaId);

    // Handle allOf, anyOf, oneOf - merge all schemas
    if (schema.allOf) {
      for (const subSchema of schema.allOf) {
        const resolved = this.resolveRef(schema, subSchema.$ref || '');
        const subFields = this.extractFieldsFromSchema(resolved, path, visitedSet);
        fields.push(...subFields);
      }
      return fields;
    }

    if (schema.anyOf || schema.oneOf) {
      const schemas = schema.anyOf || schema.oneOf;
      for (const subSchema of schemas) {
        const resolved = this.resolveRef(schema, subSchema.$ref || '');
        const subFields = this.extractFieldsFromSchema(resolved, path, visitedSet);
        fields.push(...subFields);
      }
      return fields;
    }

    // Handle $ref
    if (schema.$ref) {
      const resolved = this.resolveRef(schema, schema.$ref);
      if (resolved && resolved !== schema) {
        return this.extractFieldsFromSchema(resolved, path, visitedSet);
      }
      return fields;
    }

    // Handle properties
    if (schema.properties) {
      for (const [propName, propSchema] of Object.entries(schema.properties)) {
        const field = this.extractFieldFromProperty(propName, propSchema as any, visitedSet);
        if (field) {
          fields.push(field);
        }
      }
    }

    // Handle additionalProperties
    if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
      fields.push({
        name: '[additionalProperties]',
        type: this.createTypeDescriptorFromSchema(schema.additionalProperties),
        description: 'Additional dynamic properties',
        constraints: schema.additionalProperties.required ? { required: true } : undefined,
      });
    }

    return fields;
  }

  /**
   * Extract a single field from a property
   */
  private extractFieldFromProperty(
    name: string,
    propSchema: any,
    visited: Set<string>
  ): FieldDefinition | null {
    if (!propSchema) return null;

    const description = propSchema.description || propSchema.title || '';
    const typeDescriptor = this.createTypeDescriptorFromSchema(propSchema);

    // Handle nested objects
    if (propSchema.type === 'object' && propSchema.properties) {
      const nestedFields = this.extractFieldsFromSchema(propSchema, name, visited);
      if (nestedFields.length > 0) {
        return {
          name,
          type: {
            ...typeDescriptor,
            nestedProperties: nestedFields.map(f => f.name),
          },
          description,
        };
      }
    }

    // Handle array items
    if (propSchema.type === 'array' && propSchema.items) {
      const itemType = this.createTypeDescriptorFromSchema(propSchema.items);
      return {
        name,
        type: {
          primitiveType: itemType.primitiveType,
          isArray: true,
          genericType: itemType.primitiveType,
        },
        description,
        constraints: this.extractConstraints(propSchema),
      };
    }

    return {
      name,
      type: typeDescriptor,
      description,
      constraints: this.extractConstraints(propSchema),
    };
  }

  /**
   * Create TypeDescriptor from JSON Schema type
   */
  private createTypeDescriptorFromSchema(schema: any): TypeDescriptor {
    if (!schema) {
      return { primitiveType: 'unknown', isArray: false };
    }

    // Handle type keywords
    const typeStr = schema.type;
    const format = schema.format;

    // Map JSON Schema types to PrimitiveType
    let primitiveType: PrimitiveType = 'unknown';

    if (typeStr === 'string') {
      if (format === 'date') primitiveType = 'date';
      else if (format === 'date-time' || format === 'datetime') primitiveType = 'datetime';
      else if (format === 'time') primitiveType = 'time';
      else if (format === 'binary') primitiveType = 'binary';
      else primitiveType = 'string';
    } else if (typeStr === 'number' || typeStr === 'integer') {
      primitiveType = 'number';
    } else if (typeStr === 'boolean') {
      primitiveType = 'boolean';
    } else if (typeStr === 'array') {
      primitiveType = 'array';
    } else if (typeStr === 'object') {
      primitiveType = 'object';
    } else if (schema.type === undefined && schema.$ref) {
      primitiveType = 'unknown';
    }

    return {
      primitiveType,
      isArray: false,
    };
  }

  /**
   * Extract constraints from JSON Schema
   */
  private extractConstraints(schema: any): FieldConstraints | undefined {
    if (!schema) return undefined;

    const constraints: FieldConstraints = {
      required: schema.required === true,
    };

    if (schema.enum && Array.isArray(schema.enum)) {
      constraints.enums = schema.enum.map((e: unknown) => String(e));
    }

    if (schema.minimum !== undefined) {
      constraints.min = schema.minimum;
    }

    if (schema.maximum !== undefined) {
      constraints.max = schema.maximum;
    }

    if (schema.minLength !== undefined) {
      constraints.minLength = schema.minLength;
    }

    if (schema.maxLength !== undefined) {
      constraints.maxLength = schema.maxLength;
    }

    if (schema.pattern) {
      constraints.pattern = schema.pattern;
    }

    // Check if there are any constraints
    if (Object.keys(constraints).length === 0) {
      return undefined;
    }

    return constraints;
  }

  /**
   * Extract enumeration values from schema
   */
  extractEnumerations(schema: any): string[] {
    if (!schema) return [];

    if (schema.enum && Array.isArray(schema.enum)) {
      return schema.enum.map((e: unknown) => String(e));
    }

    return [];
  }

  /**
   * Resolve $ref reference
   */
  resolveRef(rootSchema: any, ref: string): any {
    if (!ref || !rootSchema) return rootSchema;

    // Handle local references starting with #
    if (ref.startsWith('#/')) {
      const parts = ref.substring(2).split('/');
      let current = rootSchema;

      for (const part of parts) {
        if (current && typeof current === 'object') {
          // Unescape reference path
          const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
          current = current[key];
        } else {
          return rootSchema;
        }
      }

      return current || rootSchema;
    }

    // Handle external references (URLs, file paths) - return as-is
    return rootSchema;
  }

  /**
   * Generate unique ID from name
   */
  private generateId(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9]/g, '_')
      .toLowerCase()
      .substring(0, 50);
  }

  /**
   * Infer system name from interface name
   */
  private inferSystem(name: string): string {
    const upper = name.toUpperCase();
    if (upper.includes('HIS')) return 'HIS';
    if (upper.includes('LIS')) return 'LIS';
    if (upper.includes('PACS')) return 'PACS';
    if (upper.includes('RIS')) return 'RIS';
    if (upper.includes('EMR')) return 'EMR';
    if (upper.includes('CIS')) return 'CIS';
    return 'UNKNOWN';
  }

  /**
   * Extract name from filename
   */
  private extractNameFromFileName(fileName?: string): string {
    if (!fileName) return '';
    const baseName = fileName.split('/').pop() || fileName.split('\\').pop() || '';
    return baseName.replace(/\.(json|yaml|yml)$/i, '');
  }
}