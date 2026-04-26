/**
 * WsdlParser Tests
 * Tests for WSDL 1.1 interface parsing functionality
 */

import { WsdlParser } from '../parsers/wsdl/WsdlParser.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('WsdlParser', () => {
  let parser: WsdlParser;

  beforeEach(() => {
    parser = new WsdlParser();
  });

  describe('canParse', () => {
    it('should return true for valid WSDL content', () => {
      const wsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/">
        </wsdl:definitions>`;
      expect(parser.canParse(wsdl)).toBe(true);
    });

    it('should return true for WSDL with definitions tag', () => {
      const wsdl = `<?xml version="1.0"?>
        <definitions xmlns="http://schemas.xmlsoap.org/wsdl/">
        </definitions>`;
      expect(parser.canParse(wsdl)).toBe(true);
    });

    it('should return false for non-WSDL content', () => {
      const json = '{"name": "test"}';
      expect(parser.canParse(json)).toBe(false);
    });
  });

  describe('parse', () => {
    it('should parse HIS service WSDL correctly', () => {
      const wsdlPath = join(__dirname, '../../sample_data/wsdl/his-service.wsdl');
      const wsdlContent = readFileSync(wsdlPath, 'utf-8');

      const interfaces = parser.parse(wsdlContent, 'HIS');

      expect(interfaces.length).toBeGreaterThan(0);

      const hisService = interfaces.find(i => i.name === 'HISService');
      expect(hisService).toBeDefined();
      expect(hisService?.type).toBe('WSDL');
      expect(hisService?.system).toBe('HIS');
    });

    it('should parse LIS service WSDL correctly', () => {
      const wsdlPath = join(__dirname, '../../sample_data/wsdl/lis-service.wsdl');
      const wsdlContent = readFileSync(wsdlPath, 'utf-8');

      const interfaces = parser.parse(wsdlContent, 'LIS');

      expect(interfaces.length).toBeGreaterThan(0);

      const lisService = interfaces.find(i => i.name === 'LISService');
      expect(lisService).toBeDefined();
      expect(lisService?.type).toBe('WSDL');
      expect(lisService?.system).toBe('LIS');
    });

    it('should handle empty WSDL gracefully', () => {
      const emptyWsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/">
        </wsdl:definitions>`;

      const interfaces = parser.parse(emptyWsdl);
      expect(interfaces).toEqual([]);
    });

    it('should handle WSDL without services (portType only)', () => {
      const portTypeOnly = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
                         xmlns:xsd="http://www.w3.org/2001/XMLSchema"
                         targetNamespace="http://test.com/">
          <wsdl:portType name="TestPortType">
            <wsdl:operation name="testOp">
              <wsdl:input message="tns:TestInput"/>
              <wsdl:output message="tns:TestOutput"/>
            </wsdl:operation>
          </wsdl:portType>
        </wsdl:definitions>`;

      const interfaces = parser.parse(portTypeOnly);
      expect(interfaces.length).toBeGreaterThan(0);
    });
  });

  describe('extractEnumerations', () => {
    it('should extract enum values from simpleType restriction', () => {
      const element = {
        'xsd:simpleType': {
          'xsd:restriction': {
            'xsd:enumeration': [
              { '@_value': 'M' },
              { '@_value': 'F' },
            ],
          },
        },
      };

      const enums = parser.extractEnumerations(element);
      expect(enums).toEqual(['M', 'F']);
    });

    it('should return empty array for null input', () => {
      expect(parser.extractEnumerations(null)).toEqual([]);
    });
  });

  describe('type normalization', () => {
    it('should handle XSD type prefixes correctly', () => {
      const wsdl = `<?xml version="1.0"?>
        <wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
                         xmlns:xsd="http://www.w3.org/2001/XMLSchema"
                         xmlns:tns="http://test.com/"
                         targetNamespace="http://test.com/">
          <wsdl:portType name="TestPort">
            <wsdl:operation name="TestOp">
              <wsdl:input message="tns:TestInput"/>
              <wsdl:output message="tns:TestOutput"/>
            </wsdl:operation>
          </wsdl:portType>
          <wsdl:message name="TestInput">
            <wsdl:part name="param" type="xsd:string"/>
          </wsdl:message>
          <wsdl:message name="TestOutput">
            <wsdl:part name="result" type="xsd:int"/>
          </wsdl:message>
        </wsdl:definitions>`;

      const interfaces = parser.parse(wsdl);
      expect(interfaces.length).toBeGreaterThan(0);
    });
  });

  describe('semantic field matching support', () => {
    it('should parse fields that can be matched across systems', () => {
      const wsdlPath = join(__dirname, '../../sample_data/wsdl/his-service.wsdl');
      const wsdlContent = readFileSync(wsdlPath, 'utf-8');

      const interfaces = parser.parse(wsdlContent, 'HIS');
      const hisService = interfaces.find(i => i.name === 'HISService');

      expect(hisService).toBeDefined();

      // Verify key fields exist for semantic matching
      const fieldNames = hisService!.fields.map(f => f.name);
      expect(fieldNames).toContain('patientId');
      expect(fieldNames).toContain('visitId');
      expect(fieldNames).toContain('regId');
    });
  });
});