/**
 * ParserDispatcher Tests
 * Tests for unified parser dispatcher functionality
 */

import { ParserDispatcher } from '../parsers/ParserDispatcher.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('ParserDispatcher', () => {
  let dispatcher: ParserDispatcher;

  beforeEach(() => {
    dispatcher = new ParserDispatcher();
  });

  describe('getSupportedExtensions', () => {
    it('should return list of supported extensions', () => {
      const exts = dispatcher.getSupportedExtensions();
      expect(exts).toContain('.wsdl');
      expect(exts).toContain('.xml');
      expect(exts).toContain('.json');
      expect(exts).toContain('.yaml');
      expect(exts).toContain('.yml');
      expect(exts).toContain('.dicom');
      expect(exts).toContain('.iod');
    });
  });

  describe('detectFileType', () => {
    it('should detect WSDL files by extension', () => {
      const wsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/">
        </wsdl:definitions>`;

      const result = dispatcher.detectFileType(wsdl, 'test.wsdl');
      expect(result.type).toBe('WSDL');
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('should detect WSDL files by content', () => {
      const wsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/">
          <wsdl:service name="TestService"/>
        </wsdl:definitions>`;

      const result = dispatcher.detectFileType(wsdl, 'test.xml');
      expect(result.type).toBe('WSDL');
    });

    it('should detect JSON Schema files', () => {
      const jsonSchema = JSON.stringify({
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties: {
          name: { type: 'string' }
        }
      });

      const result = dispatcher.detectFileType(jsonSchema, 'schema.json');
      expect(result.type).toBe('JSON_SCHEMA');
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('should detect OpenAPI specification', () => {
      const openApi = JSON.stringify({
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0' },
        paths: {}
      });

      const result = dispatcher.detectFileType(openApi, 'openapi.json');
      expect(result.type).toBe('JSON_SCHEMA');
      expect(result.confidence).toBeGreaterThan(0.9);
    });

    it('should detect DICOM IOD files', () => {
      const dicom = JSON.stringify({
        name: 'PatientIOD',
        modules: [{
          name: 'PatientModule',
          attributes: []
        }]
      });

      const result = dispatcher.detectFileType(dicom, 'patient.dicom');
      expect(result.type).toBe('DICOM');
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('should return UNKNOWN for unrecognized content', () => {
      const unknown = 'This is not a recognized format';
      const result = dispatcher.detectFileType(unknown, 'test.txt');
      expect(result.type).toBe('UNKNOWN');
    });
  });

  describe('parseFile', () => {
    it('should parse WSDL file correctly', async () => {
      const wsdlPath = join(__dirname, '../../sample_data/wsdl/his-service.wsdl');
      const wsdlContent = readFileSync(wsdlPath, 'utf-8');

      const interfaces = dispatcher.parseContent(wsdlContent, 'WSDL', 'HIS');
      expect(interfaces.length).toBeGreaterThan(0);
      expect(interfaces[0].type).toBe('WSDL');
    });

    it('should parse JSON Schema file correctly', async () => {
      const jsonPath = join(__dirname, '../../sample_data/json-schema/his-rest-api.json');
      const jsonContent = readFileSync(jsonPath, 'utf-8');
      const parsed = JSON.parse(jsonContent);

      const interfaces = dispatcher.parseContent(JSON.stringify(parsed), 'JSON_SCHEMA', 'HIS');
      expect(interfaces.length).toBeGreaterThan(0);
    });

    it('should parse DICOM IOD file correctly', async () => {
      const dicomPath = join(__dirname, '../../sample_data/dicom/pacs-iod.json');
      const dicomContent = readFileSync(dicomPath, 'utf-8');
      const parsed = JSON.parse(dicomContent);

      const interfaces = dispatcher.parseContent(JSON.stringify(parsed), 'DICOM', 'PACS');
      expect(interfaces.length).toBeGreaterThan(0);
      expect(interfaces[0].type).toBe('DICOM');
    });
  });

  describe('parseContent', () => {
    it('should parse WSDL content', () => {
      const wsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
                         targetNamespace="http://test.com/">
          <wsdl:service name="TestService">
            <wsdl:port name="TestPort" binding="tns:TestBinding"/>
          </wsdl:service>
        </wsdl:definitions>`;

      const interfaces = dispatcher.parseContent(wsdl, 'WSDL', 'TEST');
      expect(interfaces.length).toBeGreaterThan(0);
      expect(interfaces[0].name).toBe('TestService');
    });

    it('should parse JSON Schema content', () => {
      const jsonSchema = JSON.stringify({
        definitions: {
          Patient: {
            type: 'object',
            properties: {
              patientId: { type: 'string' },
              patientName: { type: 'string' }
            }
          }
        }
      });

      const interfaces = dispatcher.parseContent(jsonSchema, 'JSON_SCHEMA', 'HIS');
      expect(interfaces.length).toBeGreaterThan(0);
    });

    it('should handle invalid JSON gracefully', () => {
      const invalid = 'not valid json {';
      const interfaces = dispatcher.parseContent(invalid, 'JSON_SCHEMA', 'TEST');
      expect(interfaces).toEqual([]);
    });

    it('should handle DICOM JSON content', () => {
      const dicom = JSON.stringify({
        name: 'StudyIOD',
        modules: [{
          name: 'StudyModule',
          attributes: [{
            tag: '0020,0010',
            name: 'StudyID',
            vr: 'SH',
            optionality: '1'
          }]
        }]
      });

      const interfaces = dispatcher.parseContent(dicom, 'DICOM', 'PACS');
      expect(interfaces.length).toBeGreaterThan(0);
      expect(interfaces[0].name).toBe('StudyIOD');
    });
  });

  describe('getStatistics', () => {
    it('should calculate statistics correctly', () => {
      const interfaces = [
        { id: '1', name: 'Service1', system: 'HIS', type: 'WSDL' as const, fields: [] },
        { id: '2', name: 'Service2', system: 'HIS', type: 'WSDL' as const, fields: [] },
        { id: '3', name: 'Service3', system: 'LIS', type: 'JSON_SCHEMA' as const, fields: [] },
        { id: '4', name: 'Service4', system: 'PACS', type: 'DICOM' as const, fields: [] },
      ];

      const stats = dispatcher.getStatistics(interfaces);

      expect(stats.total).toBe(4);
      expect(stats.bySystem['HIS']).toBe(2);
      expect(stats.bySystem['LIS']).toBe(1);
      expect(stats.bySystem['PACS']).toBe(1);
      expect(stats.byType['WSDL']).toBe(2);
      expect(stats.byType['JSON_SCHEMA']).toBe(1);
      expect(stats.byType['DICOM']).toBe(1);
    });

    it('should handle empty array', () => {
      const stats = dispatcher.getStatistics([]);
      expect(stats.total).toBe(0);
      expect(Object.keys(stats.bySystem).length).toBe(0);
    });
  });

  describe('directory parsing', () => {
    it('should parse directory with multiple file types', async () => {
      const sampleDir = join(__dirname, '../../sample_data');

      const interfaces = await dispatcher.parseDirectory(sampleDir);

      // Should find interfaces from WSDL, JSON Schema, and DICOM files
      const types = interfaces.map(i => i.type);
      expect(types).toContain('WSDL');
      expect(types).toContain('JSON_SCHEMA');
      expect(types).toContain('DICOM');
    });

    it('should not crash on non-existent directory', async () => {
      const interfaces = await dispatcher.parseDirectory('/non/existent/path');
      expect(interfaces).toEqual([]);
    });
  });
});
