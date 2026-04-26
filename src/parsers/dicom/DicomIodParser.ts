/**
 * DICOM IOD Parser - Parses DICOM Information Object Definition files
 * Extracts attribute/tag/type/module information
 * Outputs standardized InterfaceDefinition objects
 */

import type {
  InterfaceDefinition,
  FieldDefinition,
  TypeDescriptor,
  PrimitiveType,
  FieldConstraints,
} from '../../types/index.js';

/**
 * DICOM Value Representation (VR) to PrimitiveType mapping
 */
const VR_TO_PRIMITIVE_TYPE: Record<string, PrimitiveType> = {
  // String types
  'AE': 'string', // Application Entity
  'AS': 'string', // Age String
  'CS': 'string', // Code String
  'DA': 'date',   // Date
  'DS': 'string', // Decimal String
  'DT': 'datetime', // Date Time
  'IS': 'string', // Integer String
  'LO': 'string', // Long String
  'LT': 'string', // Long Text
  'PN': 'string', // Person Name
  'SH': 'string', // Short String
  'ST': 'string', // Short Text
  'TM': 'time',   // Time
  'UC': 'string', // Unlimited Characters
  'UI': 'string', // Unique Identifier (UID)
  'UR': 'string', // URI/URL
  'UT': 'string', // Unlimited Text

  // Number types
  'FL': 'number', // Floating Point Single
  'FD': 'number', // Floating Point Double
  'OD': 'number', // Other Double (can be numeric)
  'OF': 'number', // Other Float (can be numeric)
  'OL': 'number', // Other Long (can be numeric)
  'OS': 'number', // Other Short (can be numeric)
  'SL': 'number', // Signed Long
  'SS': 'number', // Signed Short
  'UL': 'number', // Unsigned Long
  'US': 'number', // Unsigned Short

  // Other types (binary data)
  'AT': 'string', // Attribute Tag
  'OB': 'binary', // Other Binary
  'OW': 'binary', // Other Word
  'UN': 'binary', // Unknown
};

/**
 * Standard DICOM IOD structure for PACS systems
 */
export interface DicomIodModule {
  name: string;
  description?: string;
  attributes: DicomAttribute[];
}

/**
 * DICOM Attribute definition
 */
export interface DicomAttribute {
  tag: string;        // e.g., "0010,0010"
  name: string;       // e.g., "PatientName"
  vr: string;         // Value Representation
  vm?: string;        // Value Multiplicity
  optionality: string; // "1" (mandatory), "2" (conditional), "3" (optional)
  description?: string;
}

/**
 * Simplified DICOM IOD format we support
 */
export interface DicomIodDocument {
  name: string;
  system?: string;
  version?: string;
  description?: string;
  modules: DicomIodModule[];
}

export class DicomIodParser {
  /**
   * Check if content can be parsed as DICOM IOD
   */
  canParse(content: string): boolean {
    try {
      const parsed = JSON.parse(content);
      // DICOM IOD has modules and attributes structure
      return !!(
        (parsed.modules && Array.isArray(parsed.modules)) ||
        (parsed.IOD && parsed.IOD.modules) ||
        (parsed.name && (parsed.attributes || parsed.modules))
      );
    } catch {
      return false;
    }
  }

  /**
   * Parse DICOM IOD content into InterfaceDefinition array
   */
  parse(iodContent: object, sourceName?: string): InterfaceDefinition[] {
    const interfaces: InterfaceDefinition[] = [];

    const iodDoc = iodContent as DicomIodDocument;

    // Handle different DICOM IOD formats
    if (iodDoc.modules && Array.isArray(iodDoc.modules)) {
      // Our simplified format: { name, modules: [...] }
      const iface = this.convertIodToInterface(iodDoc, sourceName);
      if (iface) {
        interfaces.push(iface);
      }
    } else if ((iodContent as any).IOD?.modules) {
      // Standard DICOM IOD format with IOD wrapper
      const iod = (iodContent as any).IOD;
      const iface = this.convertIodToInterface(
        { name: iod.name, modules: iod.modules, system: sourceName },
        sourceName
      );
      if (iface) {
        interfaces.push(iface);
      }
    } else if ((iodContent as any).attributes && Array.isArray((iodContent as any).attributes)) {
      // Direct attributes format
      const iface = this.convertAttributesToInterface(
        (iodContent as any).name || 'UnknownIOD',
        (iodContent as any).attributes,
        sourceName
      );
      if (iface) {
        interfaces.push(iface);
      }
    }

    return interfaces;
  }

  /**
   * Convert DICOM IOD document to InterfaceDefinition
   */
  private convertIodToInterface(iod: DicomIodDocument, sourceName?: string): InterfaceDefinition | null {
    if (!iod || !iod.modules) return null;

    const fields: FieldDefinition[] = [];

    for (const module of iod.modules) {
      const moduleFields = this.extractFieldsFromModule(module);
      fields.push(...moduleFields);
    }

    if (fields.length === 0) {
      return {
        id: this.generateId(iod.name),
        name: iod.name,
        system: sourceName || this.inferSystem(iod.name),
        version: iod.version || '1.0',
        type: 'DICOM',
        fields: [],
        metadata: {
          description: iod.description || '',
          moduleCount: iod.modules.length,
        },
      };
    }

    return {
      id: this.generateId(iod.name),
      name: iod.name,
      system: sourceName || this.inferSystem(iod.name),
      version: iod.version || '1.0',
      type: 'DICOM',
      fields,
      metadata: {
        description: iod.description || '',
        moduleCount: iod.modules.length,
      },
    };
  }

  /**
   * Convert direct attributes to InterfaceDefinition
   */
  private convertAttributesToInterface(name: string, attributes: DicomAttribute[], sourceName?: string): InterfaceDefinition | null {
    const fields: FieldDefinition[] = [];

    for (const attr of attributes) {
      const field = this.convertAttributeToField(attr);
      if (field) {
        fields.push(field);
      }
    }

    return {
      id: this.generateId(name),
      name,
      system: sourceName || this.inferSystem(name),
      version: '1.0',
      type: 'DICOM',
      fields,
      metadata: {
        attributeCount: attributes.length,
      },
    };
  }

  /**
   * Extract fields from a DICOM module
   */
  extractFieldsFromModule(module: DicomIodModule): FieldDefinition[] {
    if (!module || !module.attributes) return [];

    const fields: FieldDefinition[] = [];

    for (const attr of module.attributes) {
      const field = this.convertAttributeToField(attr);
      if (field) {
        fields.push(field);
      }
    }

    return fields;
  }

  /**
   * Convert a DICOM attribute to FieldDefinition
   */
  private convertAttributeToField(attr: DicomAttribute): FieldDefinition | null {
    if (!attr || !attr.name) return null;

    const primitiveType = this.vrToPrimitiveType(attr.vr);
    const typeDescriptor: TypeDescriptor = {
      primitiveType,
      isArray: this.isArrayVR(attr.vr, attr.vm),
    };

    const constraints: FieldConstraints = {
      required: attr.optionality === '1',
    };

    return {
      name: attr.name,
      type: typeDescriptor,
      description: attr.description || `DICOM ${attr.tag}: ${attr.name}`,
      constraints,
      annotations: {
        originalName: attr.name,
        dicomTag: attr.tag,
        vr: attr.vr,
        vm: attr.vm,
        optionality: attr.optionality,
      },
    };
  }

  /**
   * Extract Value Representations from attribute
   */
  extractVRs(element: DicomAttribute): string[] {
    if (!element || !element.vr) return [];
    return [element.vr];
  }

  /**
   * Convert DICOM VR to PrimitiveType
   */
  private vrToPrimitiveType(vr?: string): PrimitiveType {
    if (!vr) return 'unknown';
    return VR_TO_PRIMITIVE_TYPE[vr.toUpperCase()] || 'unknown';
  }

  /**
   * Check if VR typically represents an array
   */
  private isArrayVR(vr?: string, vm?: string): boolean {
    if (!vr) return false;

    // Some VRs are always arrays
    const arrayVRs = ['OB', 'OD', 'OF', 'OL', 'OS', 'OW', 'UN'];
    if (arrayVRs.includes(vr.toUpperCase())) {
      return true;
    }

    // Check Value Multiplicity for hints
    if (vm) {
      // VM of "1-n" or "2-n" etc means multiple values
      if (vm.includes('-') || vm === '1-n') {
        return true;
      }
      // VM > 1 means array
      const vmNum = parseInt(vm, 10);
      if (!isNaN(vmNum) && vmNum > 1) {
        return true;
      }
    }

    return false;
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
    if (upper.includes('MODALITY')) return 'MODALITY';
    if (upper.includes('WORKSTATION')) return 'WORKSTATION';
    return 'PACS'; // Default for DICOM
  }
}