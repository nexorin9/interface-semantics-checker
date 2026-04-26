# 接口定义示例数据

本目录包含用于性能测试和功能验证的模拟接口定义文件。

## 目录结构

```
interfaces/
├── his/    # HIS 医院信息系统接口 (15个文件)
├── lis/    # LIS 检验信息系统接口 (12个文件)
├── pacs/   # PACS 影像信息系统接口 (10个文件)
├── ris/    # RIS 放射信息系统接口 (8个文件)
├── emr/    # EMR 电子病历系统接口 (8个文件)
└── cis/    # CIS 临床信息系统接口 (5个文件)
```

## 文件说明

- **总计**：58 个接口定义文件
- **格式**：混合格式（WSDL 和 JSON Schema）
- **用途**：性能测试、批量处理验证

## 预设差异点

为方便测试差异检测功能，各系统接口故意设计了不同的字段命名：

| 系统 | patientId 字段变体 |
|------|------------------|
| HIS | patientId, patient_id, PatientID |
| LIS | patientId, patient_id, subjectId, specimenPatientId, clientId |
| PACS | patientId, patient_id, patientIdentifier, patientUID, personId |
| EMR | patientId, patientID, emrPatientId, clinicalPatientId, healthRecordNo |

## 性能测试

运行性能测试：

```bash
# 使用 4 并行处理
node bin/cli.js --input sample_data/interfaces --output ./output --format json --parallel 4 --verbose

# 使用 8 并行处理
node bin/cli.js --input sample_data/interfaces --output ./output --format json --parallel 8 --verbose
```