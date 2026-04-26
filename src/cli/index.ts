/**
 * CLI Module for Interface Semantics Checker
 * Handles command-line argument parsing, interactive prompts, and output display
 */

import * as readline from 'readline';
import type { CLIArgs } from '../types/index.js';
import type { SummaryObject } from '../reports/ReportGenerator.js';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
  white: '\x1b[97m',
};

const bgColors = {
  red: '\x1b[41m',
  yellow: '\x1b[43m',
  green: '\x1b[42m',
};

/**
 * Parse command-line arguments
 */
export function parseArgs(argv: string[]): CLIArgs {
  const args: CLIArgs = {};

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];

    switch (arg) {
      case '--input':
      case '-i':
        args.input = argv[++i];
        break;
      case '--output':
      case '-o':
        args.output = argv[++i];
        break;
      case '--format':
      case '-f':
        args.format = argv[++i].split(',').map((f) => f.trim());
        break;
      case '--threshold':
      case '-t':
        args.threshold = parseFloat(argv[++i]);
        break;
      case '--parallel':
      case '-p':
        args.parallel = parseInt(argv[++i], 10);
        break;
      case '--verbose':
      case '-v':
        args.verbose = true;
        break;
      case '--repl':
      case '-r':
        args.repl = true;
        break;
      case '--export-fixes':
      case '-e':
        args.exportFixes = true;
        break;
      case '--help':
      case '-h':
        args.help = true;
        break;
      case '--version':
        args.version = true;
        break;
      default:
        if (arg.startsWith('-')) {
          console.error(`${colors.red}Unknown option: ${arg}${colors.reset}`);
          process.exit(1);
        }
    }
  }

  return args;
}

/**
 * Display help information
 */
export function displayHelp(): void {
  const helpText = `
${colors.bold}${colors.cyan}interface-semantics-checker${colors.reset} - 跨系统接口语义偏差台账

${colors.bold}用法:${colors.reset}
  interface-semantics-checker [选项]

${colors.bold}选项:${colors.reset}
  ${colors.green}--input, -i${colors.reset} <path>       输入接口定义文件或目录路径
  ${colors.green}--output, -o${colors.reset} <path>      输出报告目录 (默认: ./output)
  ${colors.green}--format, -f${colors.reset} <formats>  输出格式，逗号分隔 (json,csv,html,summary)
  ${colors.green}--threshold, -t${colors.reset} <0-1>    相似度阈值 (默认: 0.75)
  ${colors.green}--parallel, -p${colors.reset} <num>     并行处理数 (默认: 4)
  ${colors.green}--verbose, -v${colors.reset}            显示详细处理过程
  ${colors.green}--repl, -r${colors.reset}               启动交互式探索模式
  ${colors.green}--export-fixes, -e${colors.reset}       导出修复建议报告
  ${colors.green}--help, -h${colors.reset}               显示帮助信息
  ${colors.green}--version${colors.reset}                显示版本信息

${colors.bold}示例:${colors.reset}
  ${colors.gray}# 分析接口定义文件${colors.reset}
  interface-semantics-checker --input ./sample_data --output ./report

  ${colors.gray}# 指定相似度阈值${colors.reset}
  interface-semantics-checker -i ./wsdl -o ./out -t 0.8

  ${colors.gray}# 导出多种格式${colors.reset}
  interface-semantics-checker -i ./interfaces -f json,csv,html
`.trim();

  console.log(helpText);
}

/**
 * Display version information
 */
export function displayVersion(): void {
  console.log('interface-semantics-checker v1.0.0');
}

/**
 * Prompt user for input path interactively
 */
export async function promptForInput(): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(
      `${colors.cyan}请输入接口定义文件或目录路径: ${colors.reset}`,
      (answer) => {
        rl.close();
        resolve(answer.trim());
      }
    );
  });
}

/**
 * Display a summary in the terminal with colored output
 */
export function displaySummary(summary: SummaryObject): void {
  const { totalDiscrepancies, bySeverity, highRiskImpactCount, interfacesAnalyzed } = summary;

  console.log(`\n${colors.bold}${colors.cyan}========== 检测结果摘要 ==========${colors.reset}\n`);

  console.log(`${colors.bold}分析接口数:${colors.reset} ${interfacesAnalyzed.length}`);
  console.log(`${colors.bold}检测到差异数:${colors.reset} ${totalDiscrepancies}`);

  console.log(`\n${colors.bold}按严重程度:${colors.reset}`);
  const errorColor = bySeverity.ERROR > 0 ? colors.red : colors.green;
  const warnColor = bySeverity.WARNING > 0 ? colors.yellow : colors.green;
  console.log(
    `  ${errorColor}${colors.bold}ERROR:${colors.reset}   ${bySeverity.ERROR}`
  );
  console.log(
    `  ${warnColor}${colors.bold}WARNING:${colors.reset} ${bySeverity.WARNING}`
  );
  console.log(
    `  ${colors.green}${colors.bold}SUGGESTION:${colors.reset} ${bySeverity.SUGGESTION}`
  );

  if (highRiskImpactCount > 0) {
    console.log(
      `\n${bgColors.red}${colors.white}${colors.bold} 高风险影响链: ${highRiskImpactCount} ${colors.reset}`
    );
  }

  console.log(`\n${colors.bold}${colors.cyan}================================${colors.reset}\n`);
}

/**
 * Display progress bar in terminal
 */
export function displayProgress(current: number, total: number, message: string): void {
  const barLength = 40;
  const progress = total > 0 ? Math.min(current / total, 1) : 0;
  const filled = Math.round(barLength * progress);
  const empty = barLength - filled;

  const bar = `[${colors.green}${'█'.repeat(filled)}${colors.gray}${'░'.repeat(empty)}${colors.reset}]`;
  const percentage = Math.round(progress * 100);

  readline.cursorTo(process.stdout, 0);
  process.stdout.write(
    `${colors.cyan}${message}:${colors.reset} ${bar} ${percentage}% (${current}/${total})`
  );

  if (current >= total) {
    process.stdout.write('\n');
  }
}

/**
 * Display error message in terminal
 */
export function displayError(error: Error | string): void {
  const errorMessage = error instanceof Error ? error.message : error;
  console.error(`\n${bgColors.red}${colors.white}${colors.bold} 错误 ${colors.reset} ${colors.red}${errorMessage}${colors.reset}`);
  if (error instanceof Error && error.stack && process.env.NODE_ENV !== 'production') {
    console.error(`${colors.gray}${error.stack}${colors.reset}`);
  }
}

/**
 * Display verbose message
 */
export function displayVerbose(message: string): void {
  console.log(`${colors.gray}[VERBOSE] ${message}${colors.reset}`);
}

/**
 * Display info message
 */
export function displayInfo(message: string): void {
  console.log(`${colors.blue}[INFO] ${message}${colors.reset}`);
}

/**
 * Display success message
 */
export function displaySuccess(message: string): void {
  console.log(`${colors.green}[SUCCESS] ${message}${colors.reset}`);
}

/**
 * Create a CLI interface instance
 */
export class CLI {
  private args: CLIArgs;

  constructor(args: CLIArgs) {
    this.args = args;
  }

  getArgs(): CLIArgs {
    return this.args;
  }

  hasArg(name: keyof CLIArgs): boolean {
    return this.args[name] !== undefined;
  }

  getArg<K extends keyof CLIArgs>(name: K): CLIArgs[K] {
    return this.args[name];
  }
}

export default CLI;

// REPL Mode exports
export { ReplMode, startRepl } from './ReplMode.js';
