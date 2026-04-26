/**
 * DicomIodParser Tests
 * Tests for DICOM IOD (Information Object Definition) interface parsing functionality
 */

import { DicomIodParser } from '../parsers/dicom/DicomIodParser.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

describe('DicomIodParser', () => {
  let parser: DicomIodParser;

  beforeEach(() => {
    parser = new DicomIodParser();
  });

  describe('canParse', () => {
    it('should return true for valid DICOM IOD with modules', () => {
      const iod = JSON.stringify({
        name: 'TestIOD',
        modules: [
          {
            name: 'PatientModule',
            attributes: []
          }
        ]
      });
      expect(parser.canParse(iod)).toBe(true);
    });

    it('should return true for DICOM IOD with IOD wrapper', () => {
      const iod = JSON.stringify({
        IOD: {
          name: 'TestIOD',
          modules: []
        }
      });
      expect(parser.canParse(iod)).toBe(true);
    });

    it('should return true for direct attributes format', () => {
      const iod = JSON.stringify({
        name: 'TestIOD',
        attributes: [
          { tag: '0010,0010', name: 'PatientName', vr: 'PN' }
        ]
      });
      expect(parser.canParse(iod)).toBe(true);
    });

    it('should return false for non-JSON content', () => {
      const notJson = 'this is not json';
      expect(parser.canParse(notJson)).toBe(false);
    });

    it('should return false for plain JSON object without IOD structure', () => {
      const plainJson = JSON.stringify({ name: 'test', value: 123 });
      expect(parser.canParse(plainJson)).toBe(false);
    });
  });

  describe('parse', () => {
    it('should parse PACS IOD JSON correctly', () => {
      const iodPath = join(__dirname, '../../sample_data/dicom/pacs-iod.json');
      const iodContent = JSON.parse(readFileSync(iodPath, 'utf-8'));

      const interfaces = parser.parse(iodContent, 'PACS');

      expect(interfaces.length).toBeGreaterThan(0);

      const studyIod = interfaces.find(i => i.name === 'PACS_Study_IOD');
      expect(studyIod).toBeDefined();
      expect(studyIod?.type).toBe('DICOM');
      expect(studyIod?.system).toBe('PACS');

      // Check key DICOM fields exist for semantic matching
      const fieldNames = studyIod?.fields.map(f => f.name) || [];

      // Patient module fields
      expect(fieldNames).toContain('PatientName');
      expect(fieldNames).toContain('PatientID');
      expect(fieldNames).toContain('PatientBirthDate');
      expect(fieldNames).toContain('PatientSex');

      // Study module fields
      expect(fieldNames).toContain('StudyInstanceUID');
      expect(fieldNames).toContain('StudyDate');
      expect(fieldNames).toContain('StudyTime');
      expect(fieldNames).toContain('AccessionNumber');

      // Series module fields
      expect(fieldNames).toContain('SeriesInstanceUID');
      expect(fieldNames).toContain('SeriesNumber');
      expect(fieldNames).toContain('Modality');

      // Image module fields
      expect(fieldNames).toContain('Rows');
      expect(fieldNames).toContain('Columns');
      expect(fieldNames).toContain('BitsAllocated');
    });

    it('should correctly parse DICOM VR types', () => {
      const iod = {
        name: 'VR_Test_IOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' },
              { tag: '0010,0020', name: 'PatientID', vr: 'LO', optionality: '1' },
              { tag: '0020,000D', name: 'StudyInstanceUID', vr: 'UI', optionality: '1' },
              { tag: '0008,0020', name: 'StudyDate', vr: 'DA', optionality: '1' },
              { tag: '0008,0030', name: 'StudyTime', vr: 'TM', optionality: '1' },
              { tag: '0028,0010', name: 'Rows', vr: 'US', optionality: '1' },
              { tag: '0028,0011', name: 'Columns', vr: 'US', optionality: '1' },
              { tag: '0028,0100', name: 'BitsAllocated', vr: 'US', optionality: '1' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod);

      expect(interfaces.length).toBe(1);
      const testIod = interfaces[0];

      // Check person name (PN) maps to string
      const patientNameField = testIod.fields.find(f => f.name === 'PatientName');
      expect(patientNameField?.type.primitiveType).toBe('string');

      // Check long string (LO) maps to string
      const patientIdField = testIod.fields.find(f => f.name === 'PatientID');
      expect(patientIdField?.type.primitiveType).toBe('string');

      // Check unique identifier (UI) maps to string
      const uidField = testIod.fields.find(f => f.name === 'StudyInstanceUID');
      expect(uidField?.type.primitiveType).toBe('string');

      // Check date (DA) maps to date
      const studyDateField = testIod.fields.find(f => f.name === 'StudyDate');
      expect(studyDateField?.type.primitiveType).toBe('date');

      // Check time (TM) maps to time
      const studyTimeField = testIod.fields.find(f => f.name === 'StudyTime');
      expect(studyTimeField?.type.primitiveType).toBe('time');

      // Check unsigned short (US) maps to number
      const rowsField = testIod.fields.find(f => f.name === 'Rows');
      expect(rowsField?.type.primitiveType).toBe('number');
    });

    it('should mark required fields correctly', () => {
      const iod = {
        name: 'Required_Test_IOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0010,0010', name: 'RequiredField', vr: 'PN', optionality: '1' },
              { tag: '0010,0020', name: 'OptionalField', vr: 'LO', optionality: '3' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod);
      const testIod = interfaces[0];

      const requiredField = testIod.fields.find(f => f.name === 'RequiredField');
      expect(requiredField?.constraints?.required).toBe(true);

      const optionalField = testIod.fields.find(f => f.name === 'OptionalField');
      expect(optionalField?.constraints?.required).toBe(false);
    });

    it('should extract DICOM tag information in annotations', () => {
      const iod = {
        name: 'Annotation_Test_IOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1', description: 'Patient full name' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod);
      const testIod = interfaces[0];
      const patientNameField = testIod.fields.find(f => f.name === 'PatientName');

      expect(patientNameField?.annotations).toBeDefined();
      expect(patientNameField?.annotations?.dicomTag).toBe('0010,0010');
      expect(patientNameField?.annotations?.vr).toBe('PN');
      expect(patientNameField?.annotations?.optionality).toBe('1');
    });

    it('should handle empty IOD gracefully', () => {
      const emptyIod = { name: 'EmptyIOD', modules: [] };
      const interfaces = parser.parse(emptyIod);

      expect(interfaces.length).toBe(1);
      expect(interfaces[0].fields.length).toBe(0);
    });

    it('should handle direct attributes format without modules', () => {
      const iod = {
        name: 'DirectAttrIOD',
        attributes: [
          { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' },
          { tag: '0010,0020', name: 'PatientID', vr: 'LO', optionality: '1' }
        ]
      };

      const interfaces = parser.parse(iod);

      expect(interfaces.length).toBe(1);
      expect(interfaces[0].fields.length).toBe(2);
    });

    it('should infer PACS system from name when not specified', () => {
      const iod = {
        name: 'PACS_Study_IOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod);
      expect(interfaces[0].system).toBe('PACS');
    });

    it('should use provided system name', () => {
      const iod = {
        name: 'TestIOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod, 'MODALITY');
      expect(interfaces[0].system).toBe('MODALITY');
    });
  });

  describe('extractFieldsFromModule', () => {
    it('should extract fields from a DICOM module', () => {
      const module = {
        name: 'PatientModule',
        description: 'Patient information',
        attributes: [
          { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' },
          { tag: '0010,0020', name: 'PatientID', vr: 'LO', optionality: '1' }
        ]
      };

      const fields = parser.extractFieldsFromModule(module);

      expect(fields.length).toBe(2);
      expect(fields[0].name).toBe('PatientName');
      expect(fields[1].name).toBe('PatientID');
    });

    it('should return empty array for module without attributes', () => {
      const module = {
        name: 'EmptyModule',
        attributes: []
      };

      const fields = parser.extractFieldsFromModule(module);
      expect(fields.length).toBe(0);
    });

    it('should return empty array for null module', () => {
      const fields = parser.extractFieldsFromModule(null as any);
      expect(fields.length).toBe(0);
    });
  });

  describe('extractVRs', () => {
    it('should extract VR from attribute', () => {
      const attr = { tag: '0010,0010', name: 'PatientName', vr: 'PN', optionality: '1' };
      const vrs = parser.extractVRs(attr);
      expect(vrs).toEqual(['PN']);
    });

    it('should return empty array for null attribute', () => {
      const vrs = parser.extractVRs(null as any);
      expect(vrs).toEqual([]);
    });
  });

  describe('semantic field matching support', () => {
    it('should parse PACS fields that can be matched with HIS/LIS', () => {
      const iodPath = join(__dirname, '../../sample_data/dicom/pacs-iod.json');
      const iodContent = JSON.parse(readFileSync(iodPath, 'utf-8'));

      const interfaces = parser.parse(iodContent, 'PACS');
      const studyIod = interfaces.find(i => i.name === 'PACS_Study_IOD');

      expect(studyIod).toBeDefined();

      // PACS uses PatientID while HIS might use patientId
      const fieldNames = studyIod!.fields.map(f => f.name);
      expect(fieldNames).toContain('PatientID');
      expect(fieldNames).toContain('PatientName');
      expect(fieldNames).toContain('StudyInstanceUID');
      expect(fieldNames).toContain('StudyDate');
      expect(fieldNames).toContain('AccessionNumber');
      expect(fieldNames).toContain('Modality');

      // PACS has unique identifiers that need semantic matching
      // (StudyInstanceUID vs StudyID, AccessionNumber vs VisitID, etc.)
    });

    it('should correctly identify array types based on VM', () => {
      const iod = {
        name: 'ArrayTestIOD',
        modules: [
          {
            name: 'TestModule',
            attributes: [
              { tag: '0008,0008', name: 'ImageType', vr: 'CS', vm: '1-n', optionality: '3' },
              { tag: '0010,0010', name: 'PatientName', vr: 'PN', vm: '1', optionality: '1' }
            ]
          }
        ]
      };

      const interfaces = parser.parse(iod);
      const testIod = interfaces[0];

      const imageTypeField = testIod.fields.find(f => f.name === 'ImageType');
      expect(imageTypeField?.type.isArray).toBe(true);

      const patientNameField = testIod.fields.find(f => f.name === 'PatientName');
      expect(patientNameField?.type.isArray).toBe(false);
    });
  });

  describe('VR to PrimitiveType mapping', () => {
    it('should map string VRs correctly', () => {
      const iod = {
        name: 'StringVRTest',
        modules: [{
          name: 'TestModule',
          attributes: [
            { tag: '0010,0010', name: 'PN_Field', vr: 'PN', optionality: '1' },
            { tag: '0010,0020', name: 'LO_Field', vr: 'LO', optionality: '1' },
            { tag: '0008,0060', name: 'CS_Field', vr: 'CS', optionality: '1' }
          ]
        }]
      };

      const interfaces = parser.parse(iod);
      const fields = interfaces[0].fields;

      fields.forEach(field => {
        expect(field.type.primitiveType).toBe('string');
      });
    });

    it('should map numeric VRs correctly', () => {
      const iod = {
        name: 'NumericVRTest',
        modules: [{
          name: 'TestModule',
          attributes: [
            { tag: '0028,0010', name: 'US_Field', vr: 'US', optionality: '1' },
            { tag: '0028,0011', name: 'UL_Field', vr: 'UL', optionality: '1' },
            { tag: '0028,0100', name: 'SS_Field', vr: 'SS', optionality: '1' }
          ]
        }]
      };

      const interfaces = parser.parse(iod);
      const fields = interfaces[0].fields;

      fields.forEach(field => {
        expect(field.type.primitiveType).toBe('number');
      });
    });

    it('should map date/time VRs correctly', () => {
      const iod = {
        name: 'DateTimeVRTest',
        modules: [{
          name: 'TestModule',
          attributes: [
            { tag: '0008,0020', name: 'DA_Field', vr: 'DA', optionality: '1' },
            { tag: '0008,0030', name: 'TM_Field', vr: 'TM', optionality: '1' },
            { tag: '0008,0021', name: 'DT_Field', vr: 'DT', optionality: '3' }
          ]
        }]
      };

      const interfaces = parser.parse(iod);
      const daField = interfaces[0].fields.find(f => f.name === 'DA_Field');
      const tmField = interfaces[0].fields.find(f => f.name === 'TM_Field');
      const dtField = interfaces[0].fields.find(f => f.name === 'DT_Field');

      expect(daField?.type.primitiveType).toBe('date');
      expect(tmField?.type.primitiveType).toBe('time');
      expect(dtField?.type.primitiveType).toBe('datetime');
    });

    it('should map binary VRs correctly', () => {
      const iod = {
        name: 'BinaryVRTest',
        modules: [{
          name: 'TestModule',
          attributes: [
            { tag: '7FE0,0010', name: 'PixelData', vr: 'OB', optionality: '1' },
            { tag: '0028,0008', name: 'PixelDataOW', vr: 'OW', optionality: '3' }
          ]
        }]
      };

      const interfaces = parser.parse(iod);
      const fields = interfaces[0].fields;

      fields.forEach(field => {
        expect(field.type.primitiveType).toBe('binary');
      });
    });

    it('should handle unknown VRs', () => {
      const iod = {
        name: 'UnknownVRTest',
        modules: [{
          name: 'TestModule',
          attributes: [
            { tag: '9999,9999', name: 'CustomField', vr: 'XX', optionality: '3' }
          ]
        }]
      };

      const interfaces = parser.parse(iod);
      const field = interfaces[0].fields[0];

      expect(field.type.primitiveType).toBe('unknown');
    });
  });
});