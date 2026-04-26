#!/usr/bin/env node

/**
 * CLI Entry Point for Interface Semantics Checker
 * Executable script that loads and runs the SemanticChecker
 */

import { parseArgs, displayHelp, displayVersion, displayError, displayInfo } from '../dist/cli/index.js';
import { ConfigManager } from '../dist/config/index.js';
import { ReportGenerator } from '../dist/reports/ReportGenerator.js';
import { startRepl } from '../dist/cli/ReplMode.js';
import * as path from 'path';
import * as url from 'url';

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const argv = process.argv;

  // Parse command-line arguments
  const args = parseArgs(argv);

  // Handle --help
  if (args.help) {
    displayHelp();
    process.exit(0);
  }

  // Handle --version
  if (args.version) {
    displayVersion();
    process.exit(0);
  }

  // Initialize configuration
  const configManager = new ConfigManager();
  configManager.loadConfig(args);
  const config = configManager.getConfig();

  // Handle REPL mode
  if (config.repl) {
    try {
      await startRepl(config);
    } catch (error) {
      displayError(error instanceof Error ? error : String(error));
      process.exit(1);
    }
    return;
  }

  // Validate input path for batch mode
  if (!config.input) {
    displayError('错误: 必须指定输入路径 (--input <path>)');
    displayHelp();
    process.exit(1);
  }

  try {
    // Import SemanticChecker dynamically (will be created in task 14)
    const { SemanticChecker } = await import('../dist/SemanticChecker.js');
    const { HtmlReportGenerator } = await import('../dist/reports/HtmlReportGenerator.js');
    const { FixSuggestionGenerator } = await import('../dist/reports/FixSuggestionGenerator.js');

    displayInfo(`开始分析接口定义: ${config.input}`);

    // Initialize the semantic checker
    const checker = new SemanticChecker(config);

    // Run the complete check
    const result = await checker.run();

    if (!result) {
      displayError('分析失败: 未返回有效结果');
      process.exit(1);
    }

    // Generate reports
    const reportGen = new ReportGenerator();
    const htmlGen = new HtmlReportGenerator();

    const outputPath = config.output || './output';
    const formats = config.format || ['json', 'html'];

    displayInfo(`生成报告到: ${outputPath}`);

    // Save JSON/CSV reports
    if (formats.includes('json') || formats.includes('csv') || formats.includes('summary')) {
      const formatArray = formats.filter((f) => ['json', 'csv', 'summary'].includes(f));
      await reportGen.generateAndSave(result, outputPath, formatArray);
    }

    // Generate HTML report
    if (formats.includes('html')) {
      const htmlOutput = path.join(
        path.dirname(outputPath),
        `${path.basename(outputPath)}.html`
      );
      await htmlGen.generateAndSave(result, htmlOutput);
    }

    // Generate fix suggestions if --export-fixes is set
    if (config.exportFixes) {
      const fixGen = new FixSuggestionGenerator();
      const fixReport = fixGen.generateFixReport(result.discrepancies);

      displayInfo(`生成修复建议报告 (${fixReport.suggestions.length} 项差异)`);

      // Export fix suggestions in available formats
      const fixOutputBase = path.join(
        path.dirname(outputPath),
        `${path.basename(outputPath, path.extname(outputPath))}-fixes`
      );

      // Export markdown format
      const mdPath = await fixGen.exportFixSuggestions(fixReport, fixOutputBase, 'markdown');
      displayInfo(`修复建议 (Markdown): ${mdPath}`);

      // Export JSON format
      const jsonPath = await fixGen.exportFixSuggestions(fixReport, fixOutputBase, 'json');
      displayInfo(`修复建议 (JSON): ${jsonPath}`);
    }

    // Display summary
    const summary = reportGen.generateSummary(result);
    displaySummaryToConsole(summary);

    displayInfo('分析完成!');
  } catch (error) {
    displayError(error instanceof Error ? error : String(error));
    process.exit(1);
  }
}

function displaySummaryToConsole(summary) {
  const colors = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    green: '\x1b[32m',
    cyan: '\x1b[36m',
  };

  console.log(`\n${colors.bold}${colors.cyan}========== 检测结果摘要 ==========${colors.reset}\n`);

  console.log(`${colors.bold}分析接口数:${colors.reset} ${summary.interfacesAnalyzed.length}`);
  console.log(`${colors.bold}检测到差异数:${colors.reset} ${summary.totalDiscrepancies}`);

  console.log(`\n${colors.bold}按严重程度:${colors.reset}`);
  const errorColor = summary.bySeverity.ERROR > 0 ? colors.red : colors.green;
  const warnColor = summary.bySeverity.WARNING > 0 ? colors.yellow : colors.green;
  console.log(`  ${errorColor}${colors.bold}ERROR:${colors.reset}   ${summary.bySeverity.ERROR}`);
  console.log(`  ${warnColor}${colors.bold}WARNING:${colors.reset} ${summary.bySeverity.WARNING}`);
  console.log(`  ${colors.green}${colors.bold}SUGGESTION:${colors.reset} ${summary.bySeverity.SUGGESTION}`);

  if (summary.highRiskImpactCount > 0) {
    console.log(`\n${colors.red}${colors.bold} 高风险影响链: ${summary.highRiskImpactCount}${colors.reset}`);
  }

  console.log(`\n${colors.bold}${colors.cyan}================================${colors.reset}\n`);
}

// Run the main function
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
