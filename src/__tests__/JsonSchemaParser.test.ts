/**
 * JsonSchemaParser Tests
 * Tests for JSON Schema / OpenAPI interface parsing functionality
 */

import { JsonSchemaParser } from '../parsers/json-schema/JsonSchemaParser.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('JsonSchemaParser', () => {
  let parser: JsonSchemaParser;

  beforeEach(() => {
    parser = new JsonSchemaParser();
  });

  describe('canParse', () => {
    it('should return true for valid JSON Schema with $schema', () => {
      const schema = JSON.stringify({
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties: {
          name: { type: 'string' }
        }
      });
      expect(parser.canParse(schema)).toBe(true);
    });

    it('should return true for JSON Schema with definitions', () => {
      const schema = JSON.stringify({
        definitions: {
          Person: {
            type: 'object',
            properties: {
              name: { type: 'string' }
            }
          }
        }
      });
      expect(parser.canParse(schema)).toBe(true);
    });

    it('should return true for JSON Schema with $defs', () => {
      const schema = JSON.stringify({
        $defs: {
          Person: {
            type: 'object',
            properties: {
              name: { type: 'string' }
            }
          }
        }
      });
      expect(parser.canParse(schema)).toBe(true);
    });

    it('should return true for OpenAPI spec', () => {
      const openapi = JSON.stringify({
        openapi: '3.0.0',
        paths: {}
      });
      expect(parser.canParse(openapi)).toBe(true);
    });

    it('should return true for Swagger spec', () => {
      const swagger = JSON.stringify({
        swagger: '2.0',
        paths: {}
      });
      expect(parser.canParse(swagger)).toBe(true);
    });

    it('should return true for object with properties', () => {
      const schema = JSON.stringify({
        type: 'object',
        properties: {
          name: { type: 'string' }
        }
      });
      expect(parser.canParse(schema)).toBe(true);
    });

    it('should return true for array with items', () => {
      const schema = JSON.stringify({
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' }
          }
        }
      });
      expect(parser.canParse(schema)).toBe(true);
    });

    it('should return false for non-JSON content', () => {
      const notJson = 'this is not json';
      expect(parser.canParse(notJson)).toBe(false);
    });

    it('should return false for plain JSON object without schema indicators', () => {
      const plainJson = JSON.stringify({ name: 'test', value: 123 });
      expect(parser.canParse(plainJson)).toBe(false);
    });
  });

  describe('parse', () => {
    it('should parse HIS REST API JSON Schema correctly', () => {
      const schemaPath = join(__dirname, '../../sample_data/json-schema/his-rest-api.json');
      const schemaContent = readFileSync(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const interfaces = parser.parse(schema, 'HIS');

      expect(interfaces.length).toBeGreaterThan(0);

      // Should have extracted definitions as interfaces
      const patientDef = interfaces.find(i => i.name === 'Patient');
      expect(patientDef).toBeDefined();
      expect(patientDef?.type).toBe('JSON_SCHEMA');
      expect(patientDef?.system).toBe('HIS');

      // Check key fields exist for semantic matching
      const fieldNames = patientDef?.fields.map(f => f.name) || [];
      expect(fieldNames).toContain('patientId');
      expect(fieldNames).toContain('patientName');
    });

    it('should parse LIS REST API JSON Schema correctly', () => {
      const schemaPath = join(__dirname, '../../sample_data/json-schema/lis-rest-api.json');
      const schemaContent = readFileSync(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const interfaces = parser.parse(schema, 'LIS');

      expect(interfaces.length).toBeGreaterThan(0);

      // Should have extracted definitions as interfaces
      const specimenDef = interfaces.find(i => i.name === 'Specimen');
      expect(specimenDef).toBeDefined();
      expect(specimenDef?.type).toBe('JSON_SCHEMA');
      expect(specimenDef?.system).toBe('LIS');

      // Check key fields exist - LIS uses different field names
      const fieldNames = specimenDef?.fields.map(f => f.name) || [];
      expect(fieldNames).toContain('specimenPatientId'); // LIS equivalent of patientId
      expect(fieldNames).toContain('labVisitId'); // LIS equivalent of visitId
    });

    it('should parse OpenAPI paths as interfaces', () => {
      const openapiSchema = {
        openapi: '3.0.0',
        paths: {
          '/patients/{patientId}': {
            get: {
              operationId: 'getPatient',
              summary: 'Get patient by ID'
            }
          }
        }
      };

      const interfaces = parser.parse(openapiSchema);

      // Should create interface from path operation
      const getPatient = interfaces.find(i => i.name === 'getPatient');
      expect(getPatient).toBeDefined();
      expect(getPatient?.type).toBe('JSON_SCHEMA');
    });

    it('should handle empty schema gracefully', () => {
      const emptySchema = {};
      const interfaces = parser.parse(emptySchema);
      expect(interfaces).toEqual([]);
    });

    it('should handle schema with only definitions', () => {
      const schemaWithDefs = {
        definitions: {
          User: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' }
            }
          }
        }
      };

      const interfaces = parser.parse(schemaWithDefs);
      expect(interfaces.length).toBeGreaterThan(0);

      const userInterface = interfaces.find(i => i.name === 'User');
      expect(userInterface).toBeDefined();
      expect(userInterface?.fields.length).toBeGreaterThan(0);
    });
  });

  describe('extractEnumerations', () => {
    it('should extract enum values from schema', () => {
      const schema = {
        enum: ['M', 'F']
      };

      const enums = parser.extractEnumerations(schema);
      expect(enums).toEqual(['M', 'F']);
    });

    it('should return empty array for null input', () => {
      expect(parser.extractEnumerations(null)).toEqual([]);
    });

    it('should return empty array for schema without enum', () => {
      const schema = { type: 'string' };
      expect(parser.extractEnumerations(schema)).toEqual([]);
    });
  });

  describe('type normalization', () => {
    it('should handle string type correctly', () => {
      const schema = {
        type: 'string',
        description: 'A simple string'
      };

      const interfaces = parser.parse({
        definitions: {
          Test: schema
        }
      });

      const testInterface = interfaces.find(i => i.name === 'Test');
      expect(testInterface?.fields[0].type.primitiveType).toBe('string');
    });

    it('should handle integer type correctly', () => {
      const schema = {
        type: 'integer',
        description: 'A simple integer'
      };

      const interfaces = parser.parse({
        definitions: {
          Test: schema
        }
      });

      const testInterface = interfaces.find(i => i.name === 'Test');
      expect(testInterface?.fields[0].type.primitiveType).toBe('number');
    });

    it('should handle date format correctly', () => {
      const schema = {
        type: 'string',
        format: 'date',
        description: 'A date field'
      };

      const interfaces = parser.parse({
        definitions: {
          Test: schema
        }
      });

      const testInterface = interfaces.find(i => i.name === 'Test');
      expect(testInterface?.fields[0].type.primitiveType).toBe('date');
    });

    it('should handle date-time format correctly', () => {
      const schema = {
        type: 'string',
        format: 'date-time',
        description: 'A datetime field'
      };

      const interfaces = parser.parse({
        definitions: {
          Test: schema
        }
      });

      const testInterface = interfaces.find(i => i.name === 'Test');
      expect(testInterface?.fields[0].type.primitiveType).toBe('datetime');
    });

    it('should handle boolean type correctly', () => {
      const schema = {
        type: 'boolean',
        description: 'A boolean field'
      };

      const interfaces = parser.parse({
        definitions: {
          Test: schema
        }
      });

      const testInterface = interfaces.find(i => i.name === 'Test');
      expect(testInterface?.fields[0].type.primitiveType).toBe('boolean');
    });
  });

  describe('semantic field matching support', () => {
    it('should parse HIS fields that can be matched with LIS', () => {
      const schemaPath = join(__dirname, '../../sample_data/json-schema/his-rest-api.json');
      const schemaContent = readFileSync(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const interfaces = parser.parse(schema, 'HIS');
      const patientDef = interfaces.find(i => i.name === 'Patient');

      expect(patientDef).toBeDefined();

      // HIS uses standard field names
      const fieldNames = patientDef!.fields.map(f => f.name);
      expect(fieldNames).toContain('patientId');
      expect(fieldNames).toContain('visitId');
      expect(fieldNames).toContain('visitDate');
      expect(fieldNames).toContain('departmentCode');
      expect(fieldNames).toContain('doctorId');
    });

    it('should parse LIS fields that map to HIS but with different names', () => {
      const schemaPath = join(__dirname, '../../sample_data/json-schema/lis-rest-api.json');
      const schemaContent = readFileSync(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const interfaces = parser.parse(schema, 'LIS');
      const specimenDef = interfaces.find(i => i.name === 'Specimen');

      expect(specimenDef).toBeDefined();

      // LIS uses different field names for semantically equivalent fields
      const fieldNames = specimenDef!.fields.map(f => f.name);
      expect(fieldNames).toContain('specimenPatientId'); // maps to patientId
      expect(fieldNames).toContain('labVisitId'); // maps to visitId
      expect(fieldNames).toContain('specimenCollectTime'); // maps to visitDate
      expect(fieldNames).toContain('deptCode'); // maps to departmentCode
      expect(fieldNames).toContain('physicianId'); // maps to doctorId
    });
  });

  describe('resolveRef', () => {
    it('should resolve local $ref', () => {
      const rootSchema = {
        definitions: {
          Person: {
            type: 'object',
            properties: {
              name: { type: 'string' }
            }
          }
        }
      };

      const resolved = parser.resolveRef(rootSchema, '#/definitions/Person');
      expect(resolved).toEqual(rootSchema.definitions.Person);
    });

    it('should return root for invalid ref', () => {
      const rootSchema = { test: 'value' };

      const resolved = parser.resolveRef(rootSchema, 'invalid');
      expect(resolved).toBe(rootSchema);
    });
  });
});