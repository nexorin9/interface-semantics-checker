# Interface Semantics Checker

## Project Overview

Cross-system interface semantics deviation ledger: automatically scan HIS/LIS/PACS/RIS interface definition files (WSDL/JSON Schema/DICOM IOD), detect hidden inconsistencies in field names, code values, and data types, and generate discrepancy ledger + downstream impact analysis + repair priority recommendations.

## Background & Pain Points

In hospital informatization projects, interface integration between HIS, LIS, PACS, RIS and other systems is time-consuming and error-prone. Different system vendors may use different field naming conventions (e.g., `patientId` vs `就诊ID` vs `patient_id`), leading to:

- Difficult data integration requiring extensive manual verification
- Interface documentation inconsistent with actual implementation
- Hidden dependencies hard to detect during system upgrades
- Difficult troubleshooting with high localization costs

This tool aims to help information department engineers quickly discover semantic differences between interfaces, providing structured discrepancy reports and repair recommendations.

## Core Features

- **Multi-format Support**: Supports WSDL, JSON Schema, DICOM IOD and other interface definition files
- **Semantic Discrepancy Detection**: Detects hidden inconsistencies in field names, types, and enum values
- **Downstream Impact Analysis**: Infers potential impact of discrepancies based on field relationships
- **Priority Sorting**: Sorts discrepancies by impact scope and repair cost
- **Multi-format Reports**: Supports JSON, CSV, HTML format output
- **Interactive Exploration**: Supports REPL mode for step-by-step queries and exports

## Tech Stack

- Node.js 18+
- TypeScript 5
- fast-xml-parser (WSDL parsing)

## Installation

```bash
# Global install via npm
npm install -g interface-semantics-checker

# Or run directly with npx
npx interface-semantics-checker --help

# Local development install
npm install
```

## Quick Start

```bash
# Enter project directory
cd interface-semantics-checker

# Install dependencies
npm install

# Build TypeScript
npm run build

# Run example
node bin/cli.js --input sample_data/ --output ./output --format json,csv,html
```

## Command Line Arguments

| Argument | Description | Example |
|------|------|----------|
| `--input, -i` | Input file or directory path | `--input ./interfaces/` |
| `--output, -o` | Output directory path | `--output ./report/` |
| `--format, -f` | Output format (json/csv/html) | `--format json,csv` |
| `--threshold, -t` | Similarity threshold (0-1) | `--threshold 0.75` |
| `--parallel, -p` | Number of parallel processes | `--parallel 4` |
| `--verbose, -v` | Show detailed logs | `--verbose` |
| `--repl` | Start interactive REPL mode | `--repl` |
| `--help` | Show help information | `--help` |
| `--version` | Show version number | `--version` |

## Output Formats

### JSON Report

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

### CSV Report

Fields included: `source1, field1, source2, field2, type, severity, description, affectedSystems`

## Example Scenarios

### Scenario 1: HIS-LIS Interface Reconciliation

```bash
node bin/cli.js \
  --input sample_data/interfaces/his-registration.wsdl \
  --input sample_data/interfaces/lis-specimen.json-schema \
  --output ./report \
  --format json,csv,html \
  --threshold 0.7
```

### Scenario 2: PACS and EMR Field Alignment

```bash
node bin/cli.js \
  --input sample_data/interfaces/pacs-study.json-schema \
  --input sample_data/interfaces/emr-patient.json-schema \
  --output ./pacs-emr-report \
  --format html
```

## Project Structure

```
interface-semantics-checker/
├── bin/
│   └── cli.js              # CLI entry point
├── src/
│   ├── cli/                # Command line interface
│   ├── config/             # Configuration management
│   ├── core/               # Core engine
│   │   ├── ComparisonEngine.ts   # Discrepancy detection
│   │   ├── ImpactAnalyzer.ts     # Impact analysis
│   │   ├── PrioritySorter.ts     # Priority sorting
│   │   └── StringSimilarity.ts    # String similarity
│   ├── parsers/            # Interface parsers
│   │   ├── wsdl/           # WSDL parser
│   │   ├── json-schema/     # JSON Schema parser
│   │   └── dicom/          # DICOM IOD parser
│   ├── reports/            # Report generators
│   │   ├── ReportGenerator.ts    # JSON/CSV
│   │   ├── HtmlReportGenerator.ts # HTML
│   │   └── FixSuggestionGenerator.ts # Fix suggestions
│   ├── types/              # TypeScript type definitions
│   └── SemanticChecker.ts # Main program entry
├── sample_data/            # Sample data
├── package.json
├── tsconfig.json
├── .gitignore
└── README.md
```

## Discrepancy Types

| Type | Description | Severity |
|------|------|----------|
| NAME_MISMATCH | Field name inconsistency (patientId vs patient_id) | WARNING |
| TYPE_MISMATCH | Data type inconsistency (string vs number) | ERROR |
| ENUM_MISMATCH | Enum value set inconsistency | WARNING |
| SEMANTIC_MISMATCH | Semantic mismatch (still not matching after alias mapping) | SUGGESTION |

## Risk Levels

| Level | Description |
|------|------|
| LOW | Affects a single interface, can be fixed slowly |
| MEDIUM | Affects multiple interfaces, recommend fixing soon |
| HIGH | Affects core business processes, requires immediate action |
| CRITICAL | Affects patient safety or data integrity |

## FAQ

**Q: Which interface definition formats are supported?**

A: Currently supports WSDL 1.1/2.0, JSON Schema/OpenAPI, and simplified DICOM IOD format.

**Q: How to handle custom field aliases?**

A: You can define `aliasMap` in the configuration file, and the tool will automatically recognize Chinese aliases (e.g., "患者ID" ≈ "就诊ID").

**Q: Can it directly generate repair code?**

A: You can use the `--export-fixes` parameter to export repair suggestions, including field mapping tables and type conversion functions.

## Performance Characteristics

### Large-scale File Processing

This tool is optimized for large batches of interface files (50+):

- **Parallel Parsing**: Uses Promise.all + chunked processing, default parallelism is 4
- **Timeout Control**: Single file parsing timeout is set to 30 seconds, timeout automatically skips and logs
- **Memory Management**: Chunked processing prevents memory overflow, large directories can be processed steadily

### Performance Tuning Parameters

| Parameter | Default | Description |
|------|--------|------------|
| `--parallel, -p` | 4 | Number of concurrent processes (1-32) |

### Performance Test Data

Test environment: 58 interface definition files (mixed WSDL and JSON Schema format)

| Parallelism | Processing Time | Interfaces Parsed |
|--------|----------|------------|
| 4 | ~30s | 203 |
| 8 | ~30s | 203 |

Note: Processing time includes the full workflow of parsing, comparison, and impact analysis. The comparison phase has O(n²) complexity, and its time proportion increases as the number of interfaces grows.

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
