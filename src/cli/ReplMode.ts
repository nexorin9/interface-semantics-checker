/**
 * REPL Mode for Interface Semantics Checker
 * Interactive exploration of interface definitions, matches, and discrepancies
 */

import * as readline from 'readline';
import * as path from 'path';
import * as fs from 'fs';
import type {
  InterfaceDefinition,
  Discrepancy,
  SemanticMatch,
  DiscrepancyType,
  Severity,
  DiscrepancyReport,
} from '../types/index.js';
import { SemanticChecker, createSemanticChecker } from '../SemanticChecker.js';
import type { FullConfig } from '../types/Config.js';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
  white: '\x1b[97m',
};

/**
 * REPL Mode state
 */
interface ReplState {
  interfaces: InterfaceDefinition[];
  discrepancies: Discrepancy[];
  semanticMatches: SemanticMatch[];
  report: DiscrepancyReport | null;
  config: FullConfig;
  selectedIds: Set<number>;
  currentPage: number;
  pageSize: number;
}

/**
 * REPL Mode commands
 */
const COMMANDS = {
  HELP: ['help', 'h', '?'],
  LOAD: ['load', 'l'],
  LIST: ['list', 'ls'],
  SHOW: ['show', 's'],
  MATCHES: ['matches', 'm'],
  DISCREPANCIES: ['discrepancies', 'd'],
  EXPORT: ['export', 'e'],
  SELECT: ['select', 'sel'],
  DESELECT: ['deselect', 'dsel'],
  CLEAR: ['clear', 'c'],
  PAGE: ['page', 'p'],
  QUIT: ['quit', 'q', 'exit'],
};

const PAGE_SIZE = 10;

/**
 * Interactive REPL Mode for exploring interface semantics
 */
export class ReplMode {
  private state: ReplState;
  private rl: readline.Interface;
  private checker: SemanticChecker | null = null;

  constructor(config: FullConfig) {
    this.state = {
      interfaces: [],
      discrepancies: [],
      semanticMatches: [],
      report: null,
      config,
      selectedIds: new Set(),
      currentPage: 1,
      pageSize: PAGE_SIZE,
    };

    this.rl = this.createReadline();
  }

  /**
   * Create readline interface
   */
  private createReadline(): readline.Interface {
    return readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: `${colors.cyan}interface-checker> ${colors.reset}`,
      completer: this.completer.bind(this),
    });
  }

  /**
   * Auto-complete commands
   */
  private completer(line: string): [string[], string] {
    const commands = [
      ...COMMANDS.HELP,
      ...COMMANDS.LOAD,
      ...COMMANDS.LIST,
      ...COMMANDS.SHOW,
      ...COMMANDS.MATCHES,
      ...COMMANDS.DISCREPANCIES,
      ...COMMANDS.EXPORT,
      ...COMMANDS.SELECT,
      ...COMMANDS.DESELECT,
      ...COMMANDS.CLEAR,
      ...COMMANDS.PAGE,
      ...COMMANDS.QUIT,
    ];

    const hits = commands.filter((c) => c.startsWith(line.toLowerCase()));
    return [hits.length ? hits : [], line];
  }

  /**
   * Run the REPL loop
   */
  async runRepl(): Promise<void> {
    this.printBanner();
    this.printHelp();
    this.rl.prompt();

    this.rl.on('line', async (line) => {
      const input = line.trim();
      if (input) {
        await this.processCommand(input);
      }
      this.rl.prompt();
    });

    this.rl.on('close', () => {
      this.quit();
    });
  }

  /**
   * Process a command
   */
  private async processCommand(input: string): Promise<void> {
    const parts = input.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    try {
      if (COMMANDS.HELP.includes(cmd)) {
        this.printHelp();
      } else if (COMMANDS.LOAD.includes(cmd)) {
        await this.loadInterfaces(args);
      } else if (COMMANDS.LIST.includes(cmd)) {
        this.listInterfaces(args);
      } else if (COMMANDS.SHOW.includes(cmd)) {
        this.showInterface(args);
      } else if (COMMANDS.MATCHES.includes(cmd)) {
        this.showMatches(args);
      } else if (COMMANDS.DISCREPANCIES.includes(cmd)) {
        this.showDiscrepancies(args);
      } else if (COMMANDS.EXPORT.includes(cmd)) {
        await this.exportSelected(args);
      } else if (COMMANDS.SELECT.includes(cmd)) {
        this.selectDiscrepancy(args);
      } else if (COMMANDS.DESELECT.includes(cmd)) {
        this.deselectDiscrepancy(args);
      } else if (COMMANDS.CLEAR.includes(cmd)) {
        this.clearSelection();
      } else if (COMMANDS.PAGE.includes(cmd)) {
        this.setPage(args);
      } else if (COMMANDS.QUIT.includes(cmd)) {
        this.quit();
      } else {
        console.log(`${colors.red}未知命令: ${cmd}${colors.reset}`);
        console.log(`输入 ${colors.green}help${colors.reset} 查看可用命令`);
      }
    } catch (error) {
      console.log(`${colors.red}错误: ${error instanceof Error ? error.message : error}${colors.reset}`);
    }
  }

  /**
   * Print REPL banner
   */
  private printBanner(): void {
    console.log(`
${colors.bold}${colors.cyan}╔═══════════════════════════════════════════════════════════════╗
║     Interface Semantics Checker - 交互式探索模式                    ║
║     跨系统接口语义偏差台账                                        ║
╚═══════════════════════════════════════════════════════════════╝${colors.reset}
`);
  }

  /**
   * Print help message
   */
  private printHelp(): void {
    console.log(`
${colors.bold}可用命令:${colors.reset}

${colors.green}加载数据:${colors.reset}
  ${colors.bold}load, l <path>${colors.reset}    加载接口定义文件或目录
  ${colors.bold}list, ls${colors.reset}           列出已加载的接口
  ${colors.bold}show, s <id|name>${colors.reset} 显示指定接口详情

${colors.green}查看差异:${colors.reset}
  ${colors.bold}matches, m [iface1] [iface2]${colors.reset}  显示两接口的字段匹配结果
  ${colors.bold}discrepancies, d [filter]${colors.reset}    显示差异清单（可按severity/type筛选）
  ${colors.bold}page, p [num]${colors.reset}     设置或查看当前页码

${colors.green}导出功能:${colors.reset}
  ${colors.bold}select, sel <id>${colors.reset}   选中差异项（可多选）
  ${colors.bold}deselect, dsel <id>${colors.reset} 取消选中差异项
  ${colors.bold}clear, c${colors.reset}            清空所有选中
  ${colors.bold}export, e [format]${colors.reset}  导出选中的差异（json/csv/markdown）

${colors.green}系统命令:${colors.reset}
  ${colors.bold}help, h, ?${colors.reset}         显示帮助信息
  ${colors.bold}quit, q, exit${colors.reset}      退出REPL

${colors.bold}筛选器语法:${colors.reset}
  discrepancies [severity:ERROR|WARNING|SUGGESTION] [type:NAME_MISMATCH|TYPE_MISMATCH|...]
  示例: discrepancies severity:ERROR
  示例: discrepancies type:NAME_MISMATCH
  示例: discrepancies severity:WARNING type:TYPE_MISMATCH
`);
  }

  /**
   * Load interfaces from path
   */
  async loadInterfaces(args: string[]): Promise<void> {
    if (args.length === 0) {
      console.log(`${colors.yellow}请指定接口定义文件或目录路径${colors.reset}`);
      console.log(`用法: load <path>`);
      return;
    }

    const inputPath = args[0];
    console.log(`${colors.blue}[INFO] 正在加载接口定义: ${inputPath}${colors.reset}`);

    try {
      this.checker = createSemanticChecker({
        input: inputPath,
        output: this.state.config.output,
        verbose: false,
        threshold: this.state.config.rules.similarityThreshold,
        parallel: this.state.config.parallel,
        rules: this.state.config.rules,
        aliasMap: this.state.config.aliasMap,
      });

      const interfaces = await this.checker.loadInterfaces(inputPath);
      this.state.interfaces = interfaces;

      console.log(`${colors.green}[SUCCESS] 已加载 ${interfaces.length} 个接口定义${colors.reset}`);

      // Run comparison to get discrepancies
      if (interfaces.length >= 2) {
        console.log(`${colors.blue}[INFO] 正在比对接口...${colors.reset}`);
        this.state.discrepancies = this.checker.detectDiscrepancies(interfaces);
        const impactChains = this.checker.analyzeImpact(this.state.discrepancies, interfaces);
        this.state.report = this.checker.generateReport(interfaces, this.state.discrepancies, impactChains);

        // Get semantic matches from comparison engine
        if (this.state.interfaces.length >= 2) {
          this.state.semanticMatches = this.getSemanticMatches();
        }

        this.printSummary();
      } else {
        console.log(`${colors.yellow}[WARN] 接口数量不足2个，无法进行比对${colors.reset}`);
      }
    } catch (error) {
      console.log(`${colors.red}[ERROR] 加载失败: ${error instanceof Error ? error.message : error}${colors.reset}`);
    }
  }

  /**
   * Get semantic matches between interfaces
   */
  private getSemanticMatches(): SemanticMatch[] {
    if (!this.checker || this.state.interfaces.length < 2) {
      return [];
    }

    const matches: SemanticMatch[] = [];
    const engine = this.checker.getComparisonEngine();

    for (let i = 0; i < this.state.interfaces.length; i++) {
      for (let j = i + 1; j < this.state.interfaces.length; j++) {
        const iface1 = this.state.interfaces[i];
        const iface2 = this.state.interfaces[j];
        const ifaceMatches = engine.findSemanticMatches(
          iface1,
          iface2,
          this.state.config.aliasMap
        );
        matches.push(...ifaceMatches);
      }
    }

    return matches;
  }

  /**
   * Print summary of loaded data
   */
  private printSummary(): void {
    if (!this.state.report) {
      return;
    }

    const { summary } = this.state.report;

    console.log(`
${colors.bold}${colors.cyan}========== 数据摘要 ==========${colors.reset}
${colors.bold}接口总数:${colors.reset} ${this.state.interfaces.length}
${colors.bold}差异总数:${colors.reset} ${summary.totalDiscrepancies}
${colors.bold}匹配总数:${colors.reset} ${this.state.semanticMatches.length}

${colors.bold}按严重程度:${colors.reset}
  ${colors.red}ERROR:${colors.reset}     ${summary.bySeverity.ERROR}
  ${colors.yellow}WARNING:${colors.reset}  ${summary.bySeverity.WARNING}
  ${colors.green}SUGGESTION:${colors.reset} ${summary.bySeverity.SUGGESTION}

${colors.bold}按差异类型:${colors.reset}${Object.entries(summary.byType).map(([type, count]) =>
      `\n  ${type}: ${count}`
    ).join('')}
${colors.bold}${colors.cyan}=============================${colors.reset}
`);
  }

  /**
   * List loaded interfaces
   */
  private listInterfaces(_args: string[]): void {
    if (this.state.interfaces.length === 0) {
      console.log(`${colors.yellow}尚未加载接口数据，请先使用 ${colors.green}load${colors.reset} ${colors.yellow}命令${colors.reset}`);
      return;
    }

    console.log(`\n${colors.bold}${colors.cyan}已加载的接口 (${this.state.interfaces.length}):${colors.reset}\n`);

    this.state.interfaces.forEach((iface, idx) => {
      const selected = this.state.selectedIds.size > 0 ? '' : '  ';
      console.log(
        `${selected}${colors.green}[${idx + 1}]${colors.reset} ${colors.bold}${iface.name}${colors.reset} (${iface.system}) - ${iface.type} - ${iface.fields.length} 字段`
      );
    });
    console.log('');
  }

  /**
   * Show interface details
   */
  private showInterface(args: string[]): void {
    if (this.state.interfaces.length === 0) {
      console.log(`${colors.yellow}尚未加载接口数据${colors.reset}`);
      return;
    }

    if (args.length === 0) {
      console.log(`${colors.yellow}请指定接口名称或编号${colors.reset}`);
      console.log(`用法: show <id|name>`);
      return;
    }

    const search = args[0];
    let iface: InterfaceDefinition | undefined;

    // Try to find by index
    const idx = parseInt(search, 10) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < this.state.interfaces.length) {
      iface = this.state.interfaces[idx];
    }

    // Try to find by name
    if (!iface) {
      iface = this.state.interfaces.find(
        (i) => i.name.toLowerCase() === search.toLowerCase()
      );
    }

    // Try partial match
    if (!iface) {
      iface = this.state.interfaces.find(
        (i) => i.name.toLowerCase().includes(search.toLowerCase())
      );
    }

    if (!iface) {
      console.log(`${colors.red}未找到接口: ${search}${colors.reset}`);
      return;
    }

    console.log(`
${colors.bold}${colors.cyan}╔═══════════════════════════════════════════════════════════════╗${colors.reset}
║ ${colors.bold}接口详情:${colors.reset} ${iface.name}
${colors.cyan}╠═══════════════════════════════════════════════════════════════╣${colors.reset}
║ ID: ${iface.id}
║ 系统: ${iface.system}
║ 版本: ${iface.version || 'N/A'}
║ 类型: ${iface.type}
║ 字段数: ${iface.fields.length}
║ 源文件: ${iface.sourceFile || 'N/A'}
${colors.cyan}╚═══════════════════════════════════════════════════════════════╝${colors.reset}

${colors.bold}字段列表:${colors.reset}
`);

    iface.fields.forEach((field, idx) => {
      const typeStr = `${field.type.primitiveType}${field.type.isArray ? '[]' : ''}`;
      const required = field.constraints?.required ? `${colors.red}*${colors.reset}` : ' ';
      console.log(
        `  ${required}${colors.green}[${idx + 1}]${colors.reset} ${colors.bold}${field.name}${colors.reset} : ${colors.cyan}${typeStr}${colors.reset}`
      );
      if (field.description) {
        console.log(`      ${colors.gray}${field.description}${colors.reset}`);
      }
      if (field.constraints?.enums) {
        console.log(`      枚举值: ${field.constraints.enums.join(', ')}`);
      }
    });
    console.log('');
  }

  /**
   * Show matches between two interfaces
   */
  private showMatches(args: string[]): void {
    if (this.state.semanticMatches.length === 0) {
      console.log(`${colors.yellow}没有可显示的匹配结果，请先加载数据${colors.reset}`);
      return;
    }

    let iface1: InterfaceDefinition | undefined;
    let iface2: InterfaceDefinition | undefined;

    if (args.length >= 2) {
      iface1 = this.findInterface(args[0]);
      iface2 = this.findInterface(args[1]);
    }

    if (!iface1 || !iface2) {
      // Show all matches grouped by interface pair
      console.log(`\n${colors.bold}${colors.cyan}字段匹配结果 (总数: ${this.state.semanticMatches.length}):${colors.reset}\n`);

      this.state.semanticMatches.forEach((match, idx) => {
        const matchTypeColor = match.matchType === 'EXACT' ? colors.green :
          match.matchType === 'SIMILAR' ? colors.yellow : colors.gray;
        console.log(
          `${colors.green}[${idx + 1}]${colors.reset} ${colors.bold}${match.sourceField.name}${colors.reset} ↔ ${colors.bold}${match.targetField.name}${colors.reset} ` +
          `(相似度: ${matchTypeColor}${match.similarity.toFixed(2)}${colors.reset}, ` +
          `类型: ${matchTypeColor}${match.matchType}${colors.reset})`
        );
        if (match.reason) {
          console.log(`    原因: ${colors.gray}${match.reason}${colors.reset}`);
        }
      });
      console.log('');
      return;
    }

    // Filter matches for specific interface pair
    const filteredMatches = this.state.semanticMatches.filter(
      (m) =>
        (m.sourceField.name === iface1!.name || m.targetField.name === iface1!.name) &&
        (m.sourceField.name === iface2!.name || m.targetField.name === iface2!.name)
    );

    if (filteredMatches.length === 0) {
      console.log(`${colors.yellow}未找到 ${iface1.name} 和 ${iface2.name} 之间的匹配${colors.reset}`);
      return;
    }

    console.log(`\n${colors.bold}${colors.cyan}${iface1.name} ↔ ${iface2.name} 匹配结果:${colors.reset}\n`);

    filteredMatches.forEach((match, idx) => {
      const matchTypeColor = match.matchType === 'EXACT' ? colors.green :
        match.matchType === 'SIMILAR' ? colors.yellow : colors.gray;
      console.log(
        `${colors.green}[${idx + 1}]${colors.reset} ${colors.bold}${match.sourceField.name}${colors.reset} ↔ ${colors.bold}${match.targetField.name}${colors.reset} ` +
        `(相似度: ${matchTypeColor}${match.similarity.toFixed(2)}${colors.reset}, ` +
        `类型: ${matchTypeColor}${match.matchType}${colors.reset})`
      );
    });
    console.log('');
  }

  /**
   * Show discrepancies with optional filtering
   */
  private showDiscrepancies(args: string[]): void {
    if (this.state.discrepancies.length === 0) {
      console.log(`${colors.yellow}没有可显示的差异，请先加载数据${colors.reset}`);
      return;
    }

    // Parse filters
    let severityFilter: Severity | null = null;
    let typeFilter: DiscrepancyType | null = null;

    for (const arg of args) {
      if (arg.startsWith('severity:')) {
        const val = arg.split(':')[1].toUpperCase();
        if (['ERROR', 'WARNING', 'SUGGESTION'].includes(val)) {
          severityFilter = val as Severity;
        }
      } else if (arg.startsWith('type:')) {
        const val = arg.split(':')[1].toUpperCase();
        typeFilter = val as DiscrepancyType;
      }
    }

    // Filter discrepancies
    let filtered = this.state.discrepancies;
    if (severityFilter) {
      filtered = filtered.filter((d) => d.severity === severityFilter);
    }
    if (typeFilter) {
      filtered = filtered.filter((d) => d.discrepancyType === typeFilter);
    }

    // Pagination
    const totalPages = Math.ceil(filtered.length / this.state.pageSize);
    const startIdx = (this.state.currentPage - 1) * this.state.pageSize;
    const endIdx = startIdx + this.state.pageSize;
    const pageItems = filtered.slice(startIdx, endIdx);

    console.log(`\n${colors.bold}${colors.cyan}差异清单 (${filtered.length} 项, 第 ${this.state.currentPage}/${totalPages} 页):${colors.reset}\n`);

    if (pageItems.length === 0) {
      console.log(`${colors.yellow}当前页没有差异项${colors.reset}`);
      return;
    }

    pageItems.forEach((d, idx) => {
      const globalIdx = startIdx + idx + 1;
      const severityColor = d.severity === 'ERROR' ? colors.red :
        d.severity === 'WARNING' ? colors.yellow : colors.green;
      const selected = this.state.selectedIds.has(globalIdx) ? `${colors.green}✓${colors.reset} ` : '  ';

      console.log(
        `${selected}${colors.green}[${globalIdx}]${colors.reset} ` +
        `${severityColor}${colors.bold}${d.severity}${colors.reset} ` +
        `${colors.cyan}${d.discrepancyType}${colors.reset}`
      );
      console.log(`    ${colors.bold}${d.field1.name}${colors.reset} ↔ ${colors.bold}${d.field2.name}${colors.reset}`);
      console.log(`    说明: ${d.description}`);
      if (d.affectedInterfaces.length > 0) {
        console.log(`    影响: ${d.affectedInterfaces.join(', ')}`);
      }
      console.log('');
    });

    if (totalPages > 1) {
      console.log(`${colors.gray}使用 ${colors.green}page <num>${colors.gray} 切换页面${colors.reset}`);
    }
  }

  /**
   * Select a discrepancy for export
   */
  private selectDiscrepancy(args: string[]): void {
    if (args.length === 0) {
      console.log(`${colors.yellow}请指定差异项编号${colors.reset}`);
      console.log(`用法: select <id> [id2 id3 ...]`);
      return;
    }

    for (const arg of args) {
      const idx = parseInt(arg, 10);
      if (isNaN(idx) || idx < 1 || idx > this.state.discrepancies.length) {
        console.log(`${colors.yellow}无效的差异编号: ${arg}${colors.reset}`);
        continue;
      }
      this.state.selectedIds.add(idx);
      console.log(`${colors.green}已选中: [${idx}]${colors.reset}`);
    }

    console.log(`${colors.gray}当前已选中 ${this.state.selectedIds.size} 项${colors.reset}`);
  }

  /**
   * Deselect a discrepancy
   */
  private deselectDiscrepancy(args: string[]): void {
    if (args.length === 0) {
      console.log(`${colors.yellow}请指定要取消的差异项编号${colors.reset}`);
      return;
    }

    for (const arg of args) {
      const idx = parseInt(arg, 10);
      if (this.state.selectedIds.delete(idx)) {
        console.log(`${colors.yellow}已取消选中: [${idx}]${colors.reset}`);
      }
    }

    console.log(`${colors.gray}当前已选中 ${this.state.selectedIds.size} 项${colors.reset}`);
  }

  /**
   * Clear all selections
   */
  private clearSelection(): void {
    this.state.selectedIds.clear();
    console.log(`${colors.green}已清空所有选中项${colors.reset}`);
  }

  /**
   * Set or view current page
   */
  private setPage(args: string[]): void {
    if (args.length === 0) {
      console.log(`${colors.cyan}当前页码: ${this.state.currentPage}${colors.reset}`);
      return;
    }

    const page = parseInt(args[0], 10);
    if (isNaN(page) || page < 1) {
      console.log(`${colors.red}无效的页码${colors.reset}`);
      return;
    }

    this.state.currentPage = page;
    console.log(`${colors.green}已切换到第 ${page} 页${colors.reset}`);
  }

  /**
   * Export selected discrepancies
   */
  private async exportSelected(args: string[]): Promise<void> {
    if (this.state.selectedIds.size === 0) {
      console.log(`${colors.yellow}请先选择要导出的差异项${colors.reset}`);
      console.log(`用法: select <id> [id2 id3 ...]`);
      return;
    }

    let format = 'json';
    if (args.length > 0) {
      format = args[0].toLowerCase();
      if (!['json', 'csv', 'markdown', 'md'].includes(format)) {
        console.log(`${colors.red}不支持的格式: ${format}${colors.reset}`);
        console.log(`支持的格式: json, csv, markdown`);
        return;
      }
    }

    // Get selected discrepancies
    const selectedDiscrepancies: Discrepancy[] = [];
    for (const idx of this.state.selectedIds) {
      if (idx >= 1 && idx <= this.state.discrepancies.length) {
        selectedDiscrepancies.push(this.state.discrepancies[idx - 1]);
      }
    }

    const outputDir = this.state.config.output || './output';

    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    try {
      if (format === 'json') {
        const outputPath = path.join(outputDir, `selected-discrepancies-${Date.now()}.json`);
        fs.writeFileSync(outputPath, JSON.stringify(selectedDiscrepancies, null, 2));
        console.log(`${colors.green}[SUCCESS] 已导出到: ${outputPath}${colors.reset}`);
      } else if (format === 'csv') {
        const outputPath = path.join(outputDir, `selected-discrepancies-${Date.now()}.csv`);
        const csv = this.generateCsv(selectedDiscrepancies);
        fs.writeFileSync(outputPath, csv);
        console.log(`${colors.green}[SUCCESS] 已导出到: ${outputPath}${colors.reset}`);
      } else if (format === 'markdown' || format === 'md') {
        const outputPath = path.join(outputDir, `selected-discrepancies-${Date.now()}.md`);
        const md = this.generateMarkdown(selectedDiscrepancies);
        fs.writeFileSync(outputPath, md);
        console.log(`${colors.green}[SUCCESS] 已导出到: ${outputPath}${colors.reset}`);
      }
    } catch (error) {
      console.log(`${colors.red}[ERROR] 导出失败: ${error instanceof Error ? error.message : error}${colors.reset}`);
    }
  }

  /**
   * Generate CSV from discrepancies
   */
  private generateCsv(discrepancies: Discrepancy[]): string {
    const headers = ['ID', 'Severity', 'Type', 'Field1', 'Field2', 'Description', 'AffectedInterfaces'];
    const rows = discrepancies.map((d, idx) => [
      idx + 1,
      d.severity,
      d.discrepancyType,
      d.field1.name,
      d.field2.name,
      `"${d.description.replace(/"/g, '""')}"`,
      `"${d.affectedInterfaces.join('; ')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Generate Markdown from discrepancies
   */
  private generateMarkdown(discrepancies: Discrepancy[]): string {
    let md = `# 选中的接口差异报告\n\n`;
    md += `生成时间: ${new Date().toISOString()}\n\n`;
    md += `## 摘要\n\n`;
    md += `- 差异总数: ${discrepancies.length}\n`;
    md += `- ERROR: ${discrepancies.filter((d) => d.severity === 'ERROR').length}\n`;
    md += `- WARNING: ${discrepancies.filter((d) => d.severity === 'WARNING').length}\n`;
    md += `- SUGGESTION: ${discrepancies.filter((d) => d.severity === 'SUGGESTION').length}\n\n`;
    md += `## 差异详情\n\n`;

    discrepancies.forEach((d, idx) => {
      md += `### ${idx + 1}. ${d.field1.name} ↔ ${d.field2.name}\n\n`;
      md += `- **严重程度**: ${d.severity}\n`;
      md += `- **差异类型**: ${d.discrepancyType}\n`;
      md += `- **说明**: ${d.description}\n`;
      md += `- **影响接口**: ${d.affectedInterfaces.join(', ') || 'N/A'}\n\n`;
    });

    return md;
  }

  /**
   * Find interface by name or index
   */
  private findInterface(search: string): InterfaceDefinition | undefined {
    const idx = parseInt(search, 10) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < this.state.interfaces.length) {
      return this.state.interfaces[idx];
    }
    return this.state.interfaces.find(
      (i) => i.name.toLowerCase() === search.toLowerCase()
    );
  }

  /**
   * Quit the REPL
   */
  private quit(): void {
    console.log(`\n${colors.cyan}感谢使用 Interface Semantics Checker!${colors.reset}\n`);
    process.exit(0);
  }
}

/**
 * Start REPL mode
 */
export async function startRepl(config: FullConfig): Promise<void> {
  const repl = new ReplMode(config);
  await repl.runRepl();
}

export default ReplMode;