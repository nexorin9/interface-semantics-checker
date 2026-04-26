/**
 * WSDL Parser - Parses WSDL 1.1/2.0 interface definitions
 * Extracts service/port/operation/message/xsd:element/type information
 * Outputs standardized InterfaceDefinition objects
 */

import { XMLParser } from 'fast-xml-parser';
import type {
  InterfaceDefinition,
  FieldDefinition,
  TypeDescriptor,
  PrimitiveType,
  FieldConstraints,
} from '../../types/index.js';

export class WsdlParser {
  private parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseAttributeValue: true,
      trimValues: true,
      isArray: (name) => ['xsd:element', 'xsd:complexType', 'xsd:simpleType', 'xsd:sequence', 'xsd:choice', 'xsd:import', 'wsdl:message', 'wsdl:portType', 'wsdl:binding', 'wsdl:service', 'wsdl:operation'].includes(name),
    });
  }

  /**
   * Check if content can be parsed as WSDL
   */
  canParse(content: string): boolean {
    const trimmed = content.trim();
    return trimmed.includes('wsdl:definitions') ||
           trimmed.includes('<definitions') ||
           trimmed.includes('xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"');
  }

  /**
   * Parse WSDL XML content into InterfaceDefinition array
   */
  parse(xmlContent: string, sourceName?: string): InterfaceDefinition[] {
    const parsed = this.parser.parse(xmlContent);
    const definitions = this.findDefinitions(parsed);

    if (!definitions) {
      return [];
    }

    const interfaces: InterfaceDefinition[] = [];
    const targetNamespace = definitions['@_targetNamespace'] || '';

    // Extract types/schemas for field extraction
    const schemas = this.extractSchemas(definitions);
    const messages = this.extractMessages(definitions);

    // Extract services
    const services = this.extractServices(definitions);
    for (const service of services) {
      const iface = this.convertServiceToInterface(service, targetNamespace, sourceName, schemas, messages);
      if (iface) {
        interfaces.push(iface);
      }
    }

    // If no services found, try portTypes as interfaces
    if (interfaces.length === 0) {
      const portTypes = this.extractPortTypes(definitions);
      for (const portType of portTypes) {
        const iface = this.convertPortTypeToInterface(portType, targetNamespace, sourceName, schemas, messages);
        if (iface) {
          interfaces.push(iface);
        }
      }
    }

    return interfaces;
  }

  /**
   * Find the definitions object in parsed XML
   */
  private findDefinitions(parsed: any): any {
    if (!parsed) return null;
    if (parsed['wsdl:definitions'] || parsed['definitions']) {
      return parsed['wsdl:definitions'] || parsed['definitions'];
    }
    return parsed;
  }

  /**
   * Extract service elements
   */
  private extractServices(definitions: any): any[] {
    const services = definitions['wsdl:service'] || definitions['service'] || [];
    return Array.isArray(services) ? services : [services];
  }

  /**
   * Extract schema elements from types
   */
  private extractSchemas(definitions: any): any[] {
    const types = definitions['wsdl:types'] || definitions['types'] || {};
    const schema = types['xsd:schema'] || types['xs:schema'] || types['schema'];
    if (!schema) return [];
    return Array.isArray(schema) ? schema : [schema];
  }

  /**
   * Extract message elements
   */
  private extractMessages(definitions: any): any[] {
    const messages = definitions['wsdl:message'] || definitions['message'] || [];
    return Array.isArray(messages) ? messages : [messages];
  }

  /**
   * Extract portType elements
   */
  private extractPortTypes(definitions: any): any[] {
    const portTypes = definitions['wsdl:portType'] || definitions['portType'] || [];
    return Array.isArray(portTypes) ? portTypes : [portTypes];
  }

  /**
   * Convert WSDL Service to InterfaceDefinition
   */
  private convertServiceToInterface(
    service: any,
    targetNamespace: string,
    sourceName?: string,
    schemas: any[] = [],
    messages: any[] = []
  ): InterfaceDefinition | null {
    const serviceName = service['@_name'] || 'UnknownService';
    const ports = this.extractPorts(service);

    const allFields: FieldDefinition[] = [];
    const visitedTypes = new Set<string>();

    for (const port of ports) {
      const binding = port['wsdl:binding'] || port['binding'];
      const portTypeName = binding ? this.extractPortTypeName(binding) : null;

      // Extract fields from the service port
      const fields = this.extractFieldsFromService(port, portTypeName, targetNamespace, schemas, messages, visitedTypes);
      allFields.push(...fields);
    }

    // Always extract from ALL complex types in schemas (to get all field definitions)
    if (schemas.length > 0) {
      for (const schema of schemas) {
        const complexTypes = schema['xsd:complexType'] || schema['xs:complexType'] || [];
        const typeArray = Array.isArray(complexTypes) ? complexTypes : [complexTypes];

        for (const ct of typeArray) {
          if (ct && ct['@_name']) {
            const fields = this.extractFieldsFromComplexType(ct, schemas, visitedTypes);
            // Avoid duplicates by checking if we already have fields with these names
            const existingNames = new Set(allFields.map((f) => f.name));
            for (const field of fields) {
              if (!existingNames.has(field.name)) {
                allFields.push(field);
                existingNames.add(field.name);
              }
            }
          }
        }

        // Also extract top-level elements
        const elements = schema['xsd:element'] || schema['xs:element'] || [];
        const elemArray = Array.isArray(elements) ? elements : [elements];

        for (const elem of elemArray) {
          if (elem && elem['@_name']) {
            const type = elem['@_type'] || elem['type'];
            if (type && type.includes(':')) {
              const typeName = type.split(':')[1];
              const complexType = this.findComplexType(typeName, schemas);
              if (complexType) {
                const fields = this.extractFieldsFromComplexType(complexType, schemas, visitedTypes);
                // Avoid duplicates
                const existingNames = new Set(allFields.map((f) => f.name));
                for (const field of fields) {
                  if (!existingNames.has(field.name)) {
                    allFields.push(field);
                    existingNames.add(field.name);
                  }
                }
              }
            } else {
              // Simple type element
              allFields.push({
                name: elem['@_name'],
                type: this.createTypeDescriptor(type || 'string'),
                description: this.extractDescription(elem),
              });
            }
          }
        }
      }
    }

    return {
      id: this.generateId(serviceName),
      name: serviceName,
      system: sourceName || this.inferSystem(serviceName),
      version: '1.0',
      type: 'WSDL',
      fields: allFields,
      metadata: {
        targetNamespace,
        serviceName,
      },
    };
  }

  /**
   * Convert WSDL PortType to InterfaceDefinition
   */
  private convertPortTypeToInterface(
    portType: any,
    targetNamespace: string,
    sourceName?: string,
    schemas: any[] = [],
    messages: any[] = []
  ): InterfaceDefinition | null {
    const portTypeName = portType['@_name'] || 'UnknownPortType';
    const operations = this.extractOperations(portType);

    const fields: FieldDefinition[] = [];
    const visitedTypes = new Set<string>();

    for (const op of operations) {
      const opName = op['@_name'] || 'UnknownOperation';
      const input = op['wsdl:input'] || op['input'];
      const output = op['wsdl:output'] || op['output'];

      // Extract input parameters
      if (input) {
        const message = input['@_message'];
        if (message) {
          // Try to find message and extract fields from type
          const msg = messages.find((m) => m['@_name'] === message.split(':').pop());
          if (msg) {
            const parts = msg['wsdl:part'] || msg['part'] || [];
            const partArray = Array.isArray(parts) ? parts : [parts];
            for (const part of partArray) {
              if (part && part['@_name']) {
                const partType = part['@_type'] || part['type'];
                if (partType && partType.includes(':')) {
                  const typeName = partType.split(':')[1];
                  const complexType = this.findComplexType(typeName, schemas);
                  if (complexType) {
                    const ctFields = this.extractFieldsFromComplexType(complexType, schemas, visitedTypes);
                    fields.push(...ctFields);
                  }
                }
              }
            }
          }
          fields.push(this.createOperationField(opName + '_input', 'object', `Input for ${opName}`, message));
        }
      }

      // Extract output parameters
      if (output) {
        const message = output['@_message'];
        if (message) {
          fields.push(this.createOperationField(opName + '_output', 'object', `Output for ${opName}`, message));
        }
      }

      // Add operation as a field with description
      fields.push({
        name: opName,
        type: this.createTypeDescriptor('object'),
        description: `Operation: ${opName}`,
      });
    }

    return {
      id: this.generateId(portTypeName),
      name: portTypeName,
      system: sourceName || this.inferSystem(portTypeName),
      version: '1.0',
      type: 'WSDL',
      fields,
      metadata: {
        targetNamespace,
        portTypeName,
      },
    };
  }

  /**
   * Extract ports from service
   */
  private extractPorts(service: any): any[] {
    const ports = service['wsdl:port'] || service['port'] || [];
    return Array.isArray(ports) ? ports : [ports];
  }

  /**
   * Extract port type name from binding reference
   */
  private extractPortTypeName(binding: string): string | null {
    if (!binding) return null;
    // Handle ns0:PortTypeName or just PortTypeName
    const parts = binding.split(':');
    return parts[parts.length - 1];
  }

  /**
   * Find a complex type by name in the schemas
   */
  private findComplexType(typeName: string, schemas: any[]): any | null {
    for (const schema of schemas) {
      const complexTypes = schema['xsd:complexType'] || schema['xs:complexType'] || [];
      const typeArray = Array.isArray(complexTypes) ? complexTypes : [complexTypes];

      for (const ct of typeArray) {
        if (ct && ct['@_name'] === typeName) {
          return ct;
        }
      }
    }
    return null;
  }

  /**
   * Extract fields from service port
   */
  private extractFieldsFromService(
    _port: any,
    portTypeName: string | null,
    _targetNamespace: string,
    schemas: any[] = [],
    messages: any[] = [],
    visitedTypes: Set<string> = new Set()
  ): FieldDefinition[] {
    const fields: FieldDefinition[] = [];

    // If we have portTypeName, try to find and extract from complex types
    if (portTypeName && schemas.length > 0) {
      // Find the complex type for this portType
      const complexType = this.findComplexType(portTypeName, schemas);
      if (complexType) {
        const ctFields = this.extractFieldsFromComplexType(complexType, schemas, visitedTypes);
        fields.push(...ctFields);
      }
    }

    // Also try to extract from messages
    for (const msg of messages) {
      const msgName = msg['@_name'];
      if (msgName) {
        const parts = msg['wsdl:part'] || msg['part'] || [];
        const partArray = Array.isArray(parts) ? parts : [parts];

        for (const part of partArray) {
          if (part && part['@_name']) {
            const partType = part['@_type'] || part['type'];
            if (partType && partType.includes(':')) {
              const typeName = partType.split(':')[1];
              const complexType = this.findComplexType(typeName, schemas);
              if (complexType) {
                const ctFields = this.extractFieldsFromComplexType(complexType, schemas, visitedTypes);
                fields.push(...ctFields);
              }
            }
          }
        }
      }
    }

    return fields;
  }

  /**
   * Extract operations from portType
   */
  private extractOperations(portType: any): any[] {
    const operations = portType['wsdl:operation'] || portType['operation'] || [];
    return Array.isArray(operations) ? operations : [operations];
  }

  /**
   * Create a field definition for an operation
   */
  private createOperationField(name: string, type: PrimitiveType, description: string, messageRef?: string): FieldDefinition {
    return {
      name,
      type: this.createTypeDescriptor(type),
      description,
      annotations: messageRef ? { message: messageRef } : undefined,
    };
  }

  /**
   * Create TypeDescriptor from primitive type string
   */
  private createTypeDescriptor(typeStr: PrimitiveType | string): TypeDescriptor {
    const normalized = this.normalizeType(typeStr);
    return {
      primitiveType: normalized,
      isArray: false,
    };
  }

  /**
   * Normalize type string to PrimitiveType
   */
  private normalizeType(typeStr: string): PrimitiveType {
    if (!typeStr) return 'unknown';

    // Handle xs: and xsd: prefixes
    const baseType = typeStr.replace(/^(xs:|xsd:)/i, '').toLowerCase();

    const typeMap: Record<string, PrimitiveType> = {
      'string': 'string',
      'str': 'string',
      'xs:string': 'string',
      'xsd:string': 'string',

      'int': 'number',
      'integer': 'number',
      'xs:integer': 'number',
      'xsd:integer': 'number',
      'xs:int': 'number',
      'xsd:int': 'number',
      'long': 'number',
      'xs:long': 'number',
      'xsd:long': 'number',
      'short': 'number',
      'xs:short': 'number',
      'xsd:short': 'number',
      'decimal': 'number',
      'xs:decimal': 'number',
      'xsd:decimal': 'number',
      'float': 'number',
      'xs:float': 'number',
      'xsd:float': 'number',
      'double': 'number',
      'xs:double': 'number',
      'xsd:double': 'number',

      'boolean': 'boolean',
      'xs:boolean': 'boolean',
      'xsd:boolean': 'boolean',

      'date': 'date',
      'xs:date': 'date',
      'xsd:date': 'date',

      'datetime': 'datetime',
      'dateTime': 'datetime',
      'xs:datetime': 'datetime',
      'xs:dateTime': 'datetime',
      'xsd:datetime': 'datetime',
      'xsd:dateTime': 'datetime',

      'time': 'time',
      'xs:time': 'time',
      'xsd:time': 'time',

      'base64binary': 'binary',
      'xs:base64binary': 'binary',
      'xsd:base64binary': 'binary',
      'hexbinary': 'binary',
      'xs:hexbinary': 'binary',
      'xsd:hexbinary': 'binary',

      'array': 'array',
      'object': 'object',
    };

    return typeMap[baseType] || 'unknown';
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
   * Extract complex type fields recursively
   */
  extractFieldsFromComplexType(complexType: any, schemas: any[], visited?: Set<string>): FieldDefinition[] {
    if (!complexType || !schemas) return [];

    const fields: FieldDefinition[] = [];
    const visitedSet = visited || new Set<string>();

    // Track type name for recursion prevention
    const typeName = complexType['@_name'] || '';
    if (typeName) {
      visitedSet.add(typeName);
    }

    // Handle sequence
    const sequence = complexType['xsd:sequence'] || complexType['xs:sequence'] || complexType['sequence'] ||
                     complexType['xsd:all'] || complexType['xs:all'] || complexType['all'];
    if (sequence) {
      const elements = this.extractElementsFromSequence(sequence);
      for (const elem of elements) {
        if (!elem) continue;
        const field = this.extractFieldFromElement(elem, schemas, visitedSet);
        if (field) {
          fields.push(field);
        }
      }
    }

    // Handle choice
    const choice = complexType['xsd:choice'] || complexType['xs:choice'] || complexType['choice'];
    if (choice) {
      const elements = Array.isArray(choice['xsd:element']) ? choice['xsd:element'] :
                       [choice['xsd:element']].filter(Boolean);

      for (const elem of elements) {
        const field = this.extractFieldFromElement(elem, schemas, visitedSet);
        if (field) {
          fields.push(field);
        }
      }
    }

    // Handle complexContent (extension)
    const complexContent = complexType['xsd:complexContent'] || complexType['xs:complexContent'];
    if (complexContent) {
      const extension = complexContent['xsd:extension'] || complexContent['xs:extension'];
      if (extension) {
        const baseFields = this.resolveBaseType(extension['@_base'], schemas, visitedSet);
        fields.push(...baseFields);
      }
    }

    return fields;
  }

  /**
   * Extract field from element definition
   */
  private extractFieldFromElement(elem: any, _schemas: any[], _visited: Set<string>): FieldDefinition | null {
    if (!elem) return null;

    const name = elem['@_name'];
    if (!name) return null;

    const type = elem['@_type'] || elem['type'];
    const minOccurs = String(elem['@_minOccurs'] || '0');
    const maxOccurs = String(elem['@_maxOccurs'] || '1');
    const description = this.extractDescription(elem);

    if (!type) return null;

    // Check if it's a reference to another type
    const isArray = maxOccurs !== '1';
    const isRequired = minOccurs !== '0';

    // Resolve type
    let typeDescriptor: TypeDescriptor;
    if (type.includes(':')) {
      const typeName = type.split(':')[1];
      const primitiveType = this.normalizeType(typeName);
      typeDescriptor = {
        primitiveType,
        isArray,
        nestedProperties: primitiveType === 'object' ? [] : undefined,
      };
    } else {
      typeDescriptor = {
        primitiveType: this.normalizeType(type),
        isArray,
      };
    }

    const constraints: FieldConstraints = {
      required: isRequired,
    };

    return {
      name,
      type: typeDescriptor,
      description,
      constraints,
    };
  }

  /**
   * Extract elements from a sequence structure, handling various XML parsing edge cases
   */
  private extractElementsFromSequence(sequence: any): any[] {
    // Try direct element keys first
    if (sequence['xsd:element']) {
      const elem = sequence['xsd:element'];
      if (Array.isArray(elem)) return elem.filter(Boolean);
      // Check if elem is an object with numeric keys (indicating it was parsed as an array)
      if (typeof elem === 'object' && elem !== null) {
        const keys = Object.keys(elem);
        if (keys.length > 0 && keys.every(k => !isNaN(Number(k)))) {
          // It's an object with numeric keys - convert to array
          return keys.map(k => elem[k]).filter(Boolean);
        }
      }
      return [elem];
    }
    if (sequence['xs:element']) {
      const elem = sequence['xs:element'];
      if (Array.isArray(elem)) return elem.filter(Boolean);
      if (typeof elem === 'object' && elem !== null) {
        const keys = Object.keys(elem);
        if (keys.length > 0 && keys.every(k => !isNaN(Number(k)))) {
          return keys.map(k => elem[k]).filter(Boolean);
        }
      }
      return [elem];
    }
    if (sequence['element']) {
      const elem = sequence['element'];
      if (Array.isArray(elem)) return elem.filter(Boolean);
      if (typeof elem === 'object' && elem !== null) {
        const keys = Object.keys(elem);
        if (keys.length > 0 && keys.every(k => !isNaN(Number(k)))) {
          return keys.map(k => elem[k]).filter(Boolean);
        }
      }
      return [elem];
    }

    // Check for numeric keys containing nested element groups
    const numericKeys = Object.keys(sequence).filter(k => !isNaN(Number(k)));
    if (numericKeys.length > 0) {
      const results: any[] = [];
      for (const key of numericKeys) {
        const nested = sequence[key];
        if (typeof nested === 'object' && nested !== null) {
          // Recursively extract from nested structure
          const extracted = this.extractElementsFromSequence(nested);
          results.push(...extracted);
        }
      }
      if (results.length > 0) return results;
    }

    return [];
  }

  /**
   * Resolve base type and get its fields
   */
  private resolveBaseType(baseType: string, schemas: any[], visited: Set<string>): FieldDefinition[] {
    if (!baseType || visited.has(baseType)) return [];

    visited.add(baseType);

    const typeName = baseType.includes(':') ? baseType.split(':')[1] : baseType;

    for (const schema of schemas) {
      const complexTypes = schema['xsd:complexType'] || schema['xs:complexType'] || [];
      const typeArray = Array.isArray(complexTypes) ? complexTypes : [complexTypes];

      for (const ct of typeArray) {
        if (ct['@_name'] === typeName) {
          return this.extractFieldsFromComplexType(ct, schemas, visited);
        }
      }
    }

    return [];
  }

  /**
   * Extract enumeration values from simpleType
   */
  extractEnumerations(element: any): string[] {
    if (!element) return [];

    const simpleType = element['xsd:simpleType'] || element['xs:simpleType'] ||
                       element['simpleType'];
    if (!simpleType) return [];

    const restriction = simpleType['xsd:restriction'] || simpleType['xs:restriction'] ||
                        simpleType['restriction'];
    if (!restriction) return [];

    const enumerations = Array.isArray(restriction['xsd:enumeration']) ? restriction['xsd:enumeration'] :
                         Array.isArray(restriction['xs:enumeration']) ? restriction['xs:enumeration'] :
                         [restriction['xsd:enumeration'] || restriction['xs:enumeration']];

    return enumerations
      .filter(e => e)
      .map(e => e['@_value'] || e['value'] || '');
  }

  /**
   * Extract description/documentation from element
   */
  extractDescription(element: any): string {
    if (!element) return '';

    const documentation = element['xsd:annotation']?.['xsd:documentation'] ||
                         element['xs:annotation']?.['xs:documentation'] ||
                         element['annotation']?.['documentation'] ||
                         element['documentation'] ||
                         element['@_annotation'];

    if (typeof documentation === 'string') return documentation;
    if (typeof documentation === 'object') {
      return documentation['#text'] || documentation.toString();
    }

    return documentation?.toString() || '';
  }
}