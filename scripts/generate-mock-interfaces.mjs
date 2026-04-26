/**
 * Script to generate mock interface files for performance testing
 * Creates 50+ interface definition files with varying complexity
 */

import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const SYSTEMS = ['HIS', 'LIS', 'PACS', 'RIS', 'EMR', 'CIS'];
const DEPARTMENTS = ['内科', '外科', '儿科', '妇科', '骨科', '神经科', '心内科', '呼吸科', '消化科', '急诊'];
const FIELD_TYPES = ['string', 'number', 'integer', 'boolean', 'date', 'date-time'];
const COMMON_FIELDS = [
  { name: 'patientId', type: 'string', description: '患者ID' },
  { name: 'patientName', type: 'string', description: '患者姓名' },
  { name: 'visitId', type: 'string', description: '就诊ID' },
  { name: 'specimenId', type: 'string', description: '标本ID' },
  { name: 'studyId', type: 'string', description: '检查ID' },
  { name: 'reportId', type: 'string', description: '报告ID' },
  { name: 'doctorId', type: 'string', description: '医生工号' },
  { name: 'doctorName', type: 'string', description: '医生姓名' },
  { name: 'departmentCode', type: 'string', description: '科室编码' },
  { name: 'departmentName', type: 'string', description: '科室名称' },
  { name: 'diagnosisCode', type: 'string', description: '诊断编码' },
  { name: 'diagnosisName', type: 'string', description: '诊断名称' },
  { name: 'orderDate', type: 'date-time', description: '医嘱日期' },
  { name: 'resultDate', type: 'date-time', description: '结果日期' },
  { name: 'reportDate', type: 'date-time', description: '报告日期' },
  { name: 'gender', type: 'string', description: '性别' },
  { name: 'birthDate', type: 'date', description: '出生日期' },
  { name: 'phoneNo', type: 'string', description: '联系电话' },
  { name: 'address', type: 'string', description: '地址' },
  { name: 'remark', type: 'string', description: '备注' },
];

/**
 * Generate a random ID
 */
function generateId(prefix, index) {
  return `${prefix}${String(index).padStart(5, '0')}`;
}

/**
 * Generate a random field with variations
 */
function generateField(baseField, index, systemPrefix) {
  const variation = index % 5;
  let fieldName = baseField.name;

  // Create field name variations based on system
  if (systemPrefix === 'LIS' && baseField.name === 'patientId') {
    fieldName = variation === 0 ? 'patientId' : variation === 1 ? 'patient_id' : variation === 2 ? 'subjectId' : variation === 3 ? 'specimenPatientId' : 'clientId';
  } else if (systemPrefix === 'PACS' && baseField.name === 'patientId') {
    fieldName = variation === 0 ? 'patientId' : variation === 1 ? 'patient_id' : variation === 2 ? 'patientIdentifier' : variation === 3 ? 'patientUID' : 'personId';
  } else if (systemPrefix === 'EMR' && baseField.name === 'patientId') {
    fieldName = variation === 0 ? 'patientId' : variation === 1 ? 'patientID' : variation === 2 ? 'emrPatientId' : variation === 3 ? 'clinicalPatientId' : 'healthRecordNo';
  }

  return {
    name: fieldName,
    type: baseField.type,
    description: baseField.description
  };
}

/**
 * Generate a JSON Schema interface definition
 */
function generateJsonSchema(system, index) {
  const systemPrefix = system.substring(0, 3);
  const fields = COMMON_FIELDS.map((f, i) => generateField(f, index + i, systemPrefix));

  const schema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: `http://hospital.com/${system.toLowerCase()}/${system.toLowerCase()}-${index}.json`,
    title: `${system} ${index} - ${DEPARTMENTS[index % DEPARTMENTS.length]}接口`,
    description: `${system}系统接口定义文件 #${index}，用于${DEPARTMENTS[index % DEPARTMENTS.length]}业务`,
    version: '1.0.0',
    definitions: {}
  };

  // Generate 3-5 endpoint definitions
  const endpointCount = 3 + (index % 3);
  const endpoints = ['Patient', 'Visit', 'Order', 'Report', 'Specimen', 'Study'];

  for (let e = 0; e < endpointCount; e++) {
    const endpointName = endpoints[e % endpoints.length];
    const endpointKey = `${endpointName}${index}_${e}`;

    schema.definitions[endpointKey] = {
      type: 'object',
      title: endpointName,
      description: `${endpointName}信息定义`,
      properties: {},
      required: []
    };

    const endpointDef = schema.definitions[endpointKey];
    const fieldCount = 5 + (e % 5);

    for (let f = 0; f < fieldCount && f < fields.length; f++) {
      const field = fields[(e + f) % fields.length];
      endpointDef.properties[field.name] = {
        type: field.type,
        description: field.description
      };
      endpointDef.required.push(field.name);
    }
  }

  // Generate paths
  schema.paths = {};
  for (let e = 0; e < endpointCount; e++) {
    const endpointName = endpoints[e % endpoints.length];
    const endpointKey = `${endpointName}${index}_${e}`;
    schema.paths[`/${endpointName.toLowerCase()}/${index}_${e}`] = {
      get: {
        operationId: `get${endpointName}${index}_${e}`,
        summary: `获取${endpointName}信息`,
        description: `获取${endpointName}详细信息`,
        tags: [system],
        responses: {
          '200': {
            description: '成功',
            content: {
              'application/json': {
                schema: { $ref: `#/definitions/${endpointKey}` }
              }
            }
          }
        }
      }
    };
  }

  return schema;
}

/**
 * Generate a WSDL interface definition
 */
function generateWsdl(system, index) {
  const systemPrefix = system.substring(0, 3);
  const fields = COMMON_FIELDS.map((f, i) => generateField(f, index + i, systemPrefix));

  const wsdl = `<?xml version="1.0" encoding="UTF-8"?>
<wsdl:definitions xmlns:wsdl="http://schemas.xmlsoap.org/wsdl/"
                  xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/"
                  xmlns:tns="http://hospital.com/${system.toLowerCase()}/"
                  name="${system}Service${index}"
                  targetNamespace="http://hospital.com/${system.toLowerCase()}/">

  <wsdl:types>
    <xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema"
                targetNamespace="http://hospital.com/${system.toLowerCase()}/">

      <!-- ${system} Patient Type ${index} -->
      <xsd:complexType name="PatientType${index}">
        <xsd:sequence>
${fields.slice(0, 8).map(f => `          <xsd:element name="${f.name}" type="xsd:string" minOccurs="0"/>`).join('\n')}
        </xsd:sequence>
      </xsd:complexType>

      <!-- ${system} Visit Type ${index} -->
      <xsd:complexType name="VisitType${index}">
        <xsd:sequence>
${fields.slice(0, 10).map(f => `          <xsd:element name="${f.name}" type="xsd:string" minOccurs="0"/>`).join('\n')}
        </xsd:sequence>
      </xsd:complexType>

      <!-- ${system} Order Type ${index} -->
      <xsd:complexType name="OrderType${index}">
        <xsd:sequence>
${fields.slice(0, 6).map(f => `          <xsd:element name="${f.name}" type="xsd:string" minOccurs="0"/>`).join('\n')}
        </xsd:sequence>
      </xsd:complexType>

    </xsd:schema>
  </wsdl:types>

  <wsdl:message name="GetPatientRequest${index}">
    <wsdl:part name="patientId" type="xsd:string"/>
  </wsdl:message>
  <wsdl:message name="GetPatientResponse${index}">
    <wsdl:part name="patient" type="tns:PatientType${index}"/>
  </wsdl:message>

  <wsdl:portType name="${system}PortType${index}">
    <wsdl:operation name="getPatient${index}">
      <wsdl:input message="tns:GetPatientRequest${index}"/>
      <wsdl:output message="tns:GetPatientResponse${index}"/>
    </wsdl:operation>
  </wsdl:portType>

  <wsdl:binding name="${system}SoapBinding${index}" type="tns:${system}PortType${index}">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
    <wsdl:operation name="getPatient${index}">
      <soap:operation soapAction="http://hospital.com/${system.toLowerCase()}/getPatient${index}"/>
      <wsdl:input><soap:body use="literal"/></wsdl:input>
      <wsdl:output><soap:body use="literal"/></wsdl:output>
    </wsdl:operation>
  </wsdl:binding>

  <wsdl:service name="${system}Service${index}">
    <wsdl:port name="${system}Port${index}" binding="tns:${system}SoapBinding${index}">
      <soap:address location="http://hospital.com/${system.toLowerCase()}/service${index}"/>
    </wsdl:port>
  </wsdl:service>

</wsdl:definitions>`.trim();

  return wsdl;
}

/**
 * Main function to generate all mock interfaces
 */
function main() {
  const baseDir = join(process.cwd(), 'sample_data', 'interfaces');

  // Create directories
  const dirs = ['his', 'lis', 'pacs', 'ris', 'emr', 'cis'];
  for (const dir of dirs) {
    const fullPath = join(baseDir, dir);
    if (!existsSync(fullPath)) {
      mkdirSync(fullPath, { recursive: true });
    }
  }

  let totalFiles = 0;

  // Generate 50+ files across all systems
  // HIS: 15 files (mix of JSON Schema and WSDL)
  for (let i = 1; i <= 15; i++) {
    const system = 'HIS';
    const content = i % 3 === 0
      ? generateWsdl(system, i)
      : JSON.stringify(generateJsonSchema(system, i), null, 2);
    const ext = i % 3 === 0 ? '.wsdl' : '.json';
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}${ext}`;
    const filePath = join(baseDir, 'his', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  // LIS: 12 files
  for (let i = 1; i <= 12; i++) {
    const system = 'LIS';
    const content = i % 4 === 0
      ? generateWsdl(system, i)
      : JSON.stringify(generateJsonSchema(system, i), null, 2);
    const ext = i % 4 === 0 ? '.wsdl' : '.json';
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}${ext}`;
    const filePath = join(baseDir, 'lis', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  // PACS: 10 files
  for (let i = 1; i <= 10; i++) {
    const system = 'PACS';
    const content = JSON.stringify(generateJsonSchema(system, i), null, 2);
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}.json`;
    const filePath = join(baseDir, 'pacs', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  // RIS: 8 files
  for (let i = 1; i <= 8; i++) {
    const system = 'RIS';
    const content = i % 5 === 0
      ? generateWsdl(system, i)
      : JSON.stringify(generateJsonSchema(system, i), null, 2);
    const ext = i % 5 === 0 ? '.wsdl' : '.json';
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}${ext}`;
    const filePath = join(baseDir, 'ris', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  // EMR: 8 files
  for (let i = 1; i <= 8; i++) {
    const system = 'EMR';
    const content = i % 4 === 0
      ? generateWsdl(system, i)
      : JSON.stringify(generateJsonSchema(system, i), null, 2);
    const ext = i % 4 === 0 ? '.wsdl' : '.json';
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}${ext}`;
    const filePath = join(baseDir, 'emr', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  // CIS: 5 files
  for (let i = 1; i <= 5; i++) {
    const system = 'CIS';
    const content = i % 3 === 0
      ? generateWsdl(system, i)
      : JSON.stringify(generateJsonSchema(system, i), null, 2);
    const ext = i % 3 === 0 ? '.wsdl' : '.json';
    const fileName = `${system.toLowerCase()}-${String(i).padStart(3, '0')}${ext}`;
    const filePath = join(baseDir, 'cis', fileName);
    writeFileSync(filePath, content, 'utf-8');
    totalFiles++;
    console.log(`Created: ${filePath}`);
  }

  console.log(`\nTotal files created: ${totalFiles}`);
}

main();