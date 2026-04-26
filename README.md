# Interface Semantics Checker

## 项目简介

跨系统接口语义偏差台账：自动扫描 HIS/LIS/PACS/RIS 接口定义文件（WSDL/JSON Schema/DICOM IOD），检测字段名、码值、数据类型的隐性不一致，生成差异台账 + 下游影响分析 + 修复优先级建议。

## 背景痛点

在医院信息化项目中，HIS、LIS、PACS、RIS 等系统间的接口对接是一项耗时且容易出错的工作。不同系统厂商可能使用不同的字段命名规范（如 `patientId` vs `就诊ID` vs `patient_id`），导致：

- 数据对接困难，需要大量人工核对
- 接口文档与实际实现不一致
- 系统升级时难以发现隐性依赖
- 问题排查困难，定位成本高

本工具旨在帮助信息科工程师快速发现接口间的语义差异，提供结构化的差异报告和修复建议。

## 核心功能

- **多格式支持**：支持 WSDL、JSON Schema、DICOM IOD 等接口定义文件
- **语义差异检测**：检测字段名、类型、枚举值的隐性不一致
- **下游影响分析**：基于字段关联推断差异的潜在影响
- **优先级排序**：按影响范围和修复代价排序差异
- **多格式报告**：支持 JSON、CSV、HTML 格式输出
- **交互式探索**：支持 REPL 模式逐步查询和导出

## 技术栈

- Node.js 18+
- TypeScript 5
- fast-xml-parser（WSDL 解析）

## 安装

```bash
# 使用 npm 全局安装
npm install -g interface-semantics-checker

# 或使用 npx 直接运行
npx interface-semantics-checker --help

# 本地开发安装
npm install
```

## 快速开始

```bash
# 进入项目目录
cd interface-semantics-checker

# 安装依赖
npm install

# 编译 TypeScript
npm run build

# 运行示例
node bin/cli.js --input sample_data/ --output ./output --format json,csv,html
```

## 命令行参数

| 参数 | 说明 | 示例 |
|------|------|------|
| `--input, -i` | 输入文件或目录路径 | `--input ./interfaces/` |
| `--output, -o` | 输出目录路径 | `--output ./report/` |
| `--format, -f` | 输出格式（json/csv/html） | `--format json,csv` |
| `--threshold, -t` | 相似度阈值（0-1） | `--threshold 0.75` |
| `--parallel, -p` | 并行处理数 | `--parallel 4` |
| `--verbose, -v` | 显示详细日志 | `--verbose` |
| `--repl` | 启动交互式 REPL 模式 | `--repl` |
| `--help` | 显示帮助信息 | `--help` |
| `--version` | 显示版本号 | `--version` |

## 输出格式

### JSON 报告

```json
{
  "interfaces": [...],
  "discrepancies": [
    {
      "field1": "patientId",
      "field2": "就诊ID",
      "discrepancyType": "NAME_MISMATCH",
      "severity": "WARNING",
      "affectedInterfaces": ["HIS", "LIS"]
    }
  ],
  "impactChains": [...],
  "summary": {
    "total": 10,
    "high": 2,
    "medium": 5,
    "low": 3
  }
}
```

### CSV 报告

包含字段：`source1, field1, source2, field2, type, severity, description, affectedSystems`

## 示例场景

### 场景1：HIS-LIS 接口对账

```bash
node bin/cli.js \
  --input sample_data/interfaces/his-registration.wsdl \
  --input sample_data/interfaces/lis-specimen.json-schema \
  --output ./report \
  --format json,csv,html \
  --threshold 0.7
```

### 场景2：PACS 与 EMR 字段对齐

```bash
node bin/cli.js \
  --input sample_data/interfaces/pacs-study.json-schema \
  --input sample_data/interfaces/emr-patient.json-schema \
  --output ./pacs-emr-report \
  --format html
```

## 项目结构

```
interface-semantics-checker/
├── bin/
│   └── cli.js              # CLI 入口
├── src/
│   ├── cli/                # 命令行界面
│   ├── config/             # 配置管理
│   ├── core/               # 核心引擎
│   │   ├── ComparisonEngine.ts   # 差异检测
│   │   ├── ImpactAnalyzer.ts     # 影响分析
│   │   ├── PrioritySorter.ts     # 优先级排序
│   │   └── StringSimilarity.ts    # 字符串相似度
│   ├── parsers/            # 接口解析器
│   │   ├── wsdl/           # WSDL 解析器
│   │   ├── json-schema/     # JSON Schema 解析器
│   │   └── dicom/          # DICOM IOD 解析器
│   ├── reports/            # 报告生成器
│   │   ├── ReportGenerator.ts    # JSON/CSV
│   │   ├── HtmlReportGenerator.ts # HTML
│   │   └── FixSuggestionGenerator.ts # 修复建议
│   ├── types/              # TypeScript 类型定义
│   └── SemanticChecker.ts # 主程序入口
├── sample_data/            # 示例数据
├── package.json
├── tsconfig.json
├── .gitignore
└── README.md
```

## 差异类型

| 类型 | 说明 | 严重程度 |
|------|------|----------|
| NAME_MISMATCH | 字段名不一致（patientId vs patient_id） | WARNING |
| TYPE_MISMATCH | 数据类型不一致（string vs number） | ERROR |
| ENUM_MISMATCH | 枚举值集合不一致 | WARNING |
| SEMANTIC_MISMATCH | 语义不匹配（别名映射后仍不匹配） | SUGGESTION |

## 风险等级

| 等级 | 说明 |
|------|------|
| LOW | 影响单一接口，可缓慢修复 |
| MEDIUM | 影响多个接口，建议近期修复 |
| HIGH | 影响核心业务流程，需立即处理 |
| CRITICAL | 影响患者安全或数据完整性 |

## 常见问题

**Q: 支持哪些接口定义格式？**

A: 目前支持 WSDL 1.1/2.0、JSON Schema/OpenAPI、DICOM IOD 简化格式。

**Q: 如何处理自定义字段别名？**

A: 可在配置文件中定义 `aliasMap`，工具会自动识别中文别名（如"患者ID"≈"就诊ID"）。

**Q: 能否直接生成修复代码？**

A: 可使用 `--export-fixes` 参数导出修复建议，包括字段映射表和类型转换函数。

## 性能特性

### 大批量文件处理

本工具针对大批量接口文件（50+）进行了优化：

- **并行解析**：使用 Promise.all + 分块处理，默认并行度为 4
- **超时控制**：单个文件解析超时设置为 30 秒，超时自动跳过并记录
- **内存管理**：分块处理避免内存溢出，大型目录可持续稳定处理

### 性能调优参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `--parallel, -p` | 4 | 并行处理的并发数（1-32） |

### 性能测试数据

测试环境：58 个接口定义文件（包含 WSDL 和 JSON Schema 混合格式）

| 并行数 | 处理时间 | 解析接口数 |
|--------|----------|------------|
| 4 | ~30s | 203 |
| 8 | ~30s | 203 |

注：处理时间包含完整的解析、比对、影响分析全流程。比对阶段为 O(n²) 复杂度，当接口数量增加时该阶段耗时占比上升。

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
