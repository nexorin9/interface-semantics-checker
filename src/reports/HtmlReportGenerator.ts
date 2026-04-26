/**
 * HTML Report Generator
 * Generates interactive HTML reports with visual charts and discrepancy matrices
 */

import type {
  DiscrepancyReport,
  Discrepancy,
  InterfaceDefinition,
  SemanticMatch,
  Severity,
} from '../types/index.js';

import { PrioritySorter } from '../core/index.js';

export interface HtmlReportOptions {
  title?: string;
  includeStyles?: boolean;
  includeScripts?: boolean;
}

/**
 * Severity colors for visual representation
 */
const SEVERITY_COLORS: Record<Severity, string> = {
  ERROR: '#dc3545',
  WARNING: '#ffc107',
  SUGGESTION: '#28a745',
};

/**
 * Discrepancy type labels (Chinese)
 */
const DISCREPANCY_TYPE_LABELS: Record<string, string> = {
  NAME_MISMATCH: '字段名不一致',
  TYPE_MISMATCH: '数据类型不一致',
  ENUM_MISMATCH: '枚举值不一致',
  SEMANTIC_MISMATCH: '语义不匹配',
  CONSTRAINT_MISMATCH: '约束条件不一致',
  DESCRIPTION_MISMATCH: '描述不一致',
};

/**
 * Severity labels (Chinese)
 */
const SEVERITY_LABELS: Record<Severity, string> = {
  ERROR: '严重',
  WARNING: '警告',
  SUGGESTION: '建议',
};

/**
 * HtmlReportGenerator - generates interactive HTML visual reports
 */
export class HtmlReportGenerator {
  private options: Required<HtmlReportOptions>;

  constructor(options: HtmlReportOptions = {}) {
    this.options = {
      title: options.title ?? '接口语义偏差台账报告',
      includeStyles: options.includeStyles ?? true,
      includeScripts: options.includeScripts ?? true,
    };
  }

  /**
   * Generate and save HTML report to file
   */
  async generateAndSave(report: DiscrepancyReport, outputPath: string): Promise<string> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const outputDir = path.dirname(outputPath);
    await fs.mkdir(outputDir, { recursive: true });

    const html = this.generateFullHtml(report);
    await fs.writeFile(outputPath, html, 'utf-8');

    return outputPath;
  }

  /**
   * Generate an SVG-based severity pie chart
   */
  generateSeverityChart(discrepancies: Discrepancy[]): string {
    const counts = { ERROR: 0, WARNING: 0, SUGGESTION: 0 };
    for (const d of discrepancies) {
      counts[d.severity]++;
    }

    const total = discrepancies.length || 1;
    const slices: string[] = [];
    let currentAngle = 0;

    const severities: Severity[] = ['ERROR', 'WARNING', 'SUGGESTION'];
    const labels: Record<Severity, string> = {
      ERROR: `严重 (${counts.ERROR})`,
      WARNING: `警告 (${counts.WARNING})`,
      SUGGESTION: `建议 (${counts.SUGGESTION})`,
    };

    for (const sev of severities) {
      const percentage = counts[sev] / total;
      const angle = percentage * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;

      const x1 = 50 + 40 * Math.cos(((startAngle - 90) * Math.PI) / 180);
      const y1 = 50 + 40 * Math.sin(((startAngle - 90) * Math.PI) / 180);
      const x2 = 50 + 40 * Math.cos(((endAngle - 90) * Math.PI) / 180);
      const y2 = 50 + 40 * Math.sin(((endAngle - 90) * Math.PI) / 180);

      const largeArc = angle > 180 ? 1 : 0;
      const color = SEVERITY_COLORS[sev];

      if (percentage > 0) {
        slices.push(
          `<path d="M50,50 L${x1},${y1} A40,40 0 ${largeArc},1 ${x2},${y2} Z" fill="${color}" stroke="#fff" stroke-width="1"/>` +
          `<text x="${50 + 25 * Math.cos(((startAngle + endAngle - 180) * Math.PI) / 180)}" ` +
          `y="${50 + 25 * Math.sin(((startAngle + endAngle - 180) * Math.PI) / 180)}" ` +
          `fill="#fff" font-size="8" text-anchor="middle" dominant-baseline="middle">${counts[sev] > 0 ? counts[sev] : ''}</text>`
        );
      }

      currentAngle = endAngle;
    }

    // Legend
    const legendItems = severities.map((sev) => `
      <div style="display:flex;align-items:center;gap:4px;margin:4px 0;">
        <div style="width:12px;height:12px;background:${SEVERITY_COLORS[sev]};border-radius:2px;"></div>
        <span style="font-size:12px;">${labels[sev]}</span>
      </div>
    `).join('');

    return `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <svg width="120" height="120" viewBox="0 0 100 100" style="margin-bottom:8px;">
          ${slices.length > 0 ? slices : `<circle cx="50" cy="50" r="40" fill="#ccc" />`}
        </svg>
        <div style="text-align:center;">${legendItems}</div>
      </div>
    `;
  }

  /**
   * Generate a discrepancy type distribution bar chart
   */
  generateTypeDistributionChart(discrepancies: Discrepancy[]): string {
    const typeCounts: Record<string, number> = {};
    for (const d of discrepancies) {
      typeCounts[d.discrepancyType] = (typeCounts[d.discrepancyType] || 0) + 1;
    }

    const maxCount = Math.max(...Object.values(typeCounts), 1);
    const entries = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      return '<p style="text-align:center;color:#666;">无差异记录</p>';
    }

    const bars = entries.map(([type, count]) => {
      const width = (count / maxCount) * 100;
      const label = DISCREPANCY_TYPE_LABELS[type] || type;
      return `
        <div style="margin:8px 0;">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:2px;">
            <span>${label}</span>
            <span>${count}</span>
          </div>
          <div style="height:16px;background:#f0f0f0;border-radius:4px;overflow:hidden;">
            <div style="height:100%;width:${width}%;background:#667eea;border-radius:4px;"></div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div style="padding:8px;">
        ${bars}
      </div>
    `;
  }

  /**
   * Generate a discrepancy matrix heatmap
   */
  generateDiscrepancyMatrix(interfaces: InterfaceDefinition[], discrepancies: Discrepancy[]): string {
    if (interfaces.length < 2) {
      return '<p style="text-align:center;color:#666;">接口数量不足，无法生成矩阵</p>';
    }

    // Build matrix of discrepancy counts
    const matrix: number[][] = [];
    for (let i = 0; i < interfaces.length; i++) {
      matrix[i] = [];
      for (let j = 0; j < interfaces.length; j++) {
        matrix[i][j] = 0;
      }
    }

    for (const d of discrepancies) {
      if (d.affectedInterfaces.length >= 2) {
        const idx1 = interfaces.findIndex((iface) => iface.name === d.affectedInterfaces[0]);
        const idx2 = interfaces.findIndex((iface) => iface.name === d.affectedInterfaces[1]);
        if (idx1 >= 0 && idx2 >= 0) {
          matrix[idx1][idx2]++;
          matrix[idx2][idx1]++;
        }
      }
    }

    const maxVal = Math.max(...matrix.map((row) => Math.max(...row)), 1);

    // Header row
    let headerCells = '<th></th>';
    for (const iface of interfaces) {
      headerCells += `<th title="${iface.name}">${this.truncate(iface.name, 10)}</th>`;
    }

    // Data rows
    let rows = '';
    for (let i = 0; i < interfaces.length; i++) {
      rows += `<tr><td title="${interfaces[i].name}">${this.truncate(interfaces[i].name, 10)}</td>`;
      for (let j = 0; j < interfaces.length; j++) {
        const val = matrix[i][j];
        const intensity = val / maxVal;
        const color = val === 0 ? '#f8f9fa' : this.getHeatColor(intensity);
        rows += `<td style="background:${color};text-align:center;cursor:pointer;"
                      onclick="showMatrixDetail('${interfaces[i].name}','${interfaces[j].name}',${val})"
                      title="${interfaces[i].name} vs ${interfaces[j].name}: ${val}个差异">${val > 0 ? val : '-'}</td>`;
      }
      rows += '</tr>';
    }

    return `
      <div style="overflow-x:auto;">
        <table class="matrix-table" style="border-collapse:collapse;font-size:12px;">
          <thead><tr>${headerCells}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p style="font-size:11px;color:#666;margin-top:8px;">点击单元格查看详情</p>
    `;
  }

  /**
   * Generate field lineage SVG diagram
   */
  generateFieldLineageSvg(interfaces: InterfaceDefinition[], matches: SemanticMatch[]): string {
    if (interfaces.length === 0) {
      return '<p style="text-align:center;color:#666;">无接口数据</p>';
    }

    const svgWidth = Math.max(800, interfaces.length * 120);
    const svgHeight = 300;
    const ifaceWidth = (svgWidth - 80) / interfaces.length;
    const nodeHeight = 40;

    // Collect matched field pairs
    const fieldPairs: Array<{ source: string; target: string; similarity: number; matchType: string }> = [];
    for (const m of matches) {
      fieldPairs.push({
        source: m.sourceField.name,
        target: m.targetField.name,
        similarity: m.similarity,
        matchType: m.matchType,
      });
    }

    // Draw interface nodes
    let nodes = '';
    for (let i = 0; i < interfaces.length; i++) {
      const x = 40 + i * ifaceWidth;
      const y = 30;
      const iface = interfaces[i];
      const fieldCount = iface.fields.length;
      nodes += `
        <rect x="${x}" y="${y}" width="${ifaceWidth - 10}" height="${nodeHeight}"
              rx="4" fill="#4f46e5" stroke="#4338ca" stroke-width="1"/>
        <text x="${x + (ifaceWidth - 10) / 2}" y="${y + 15}"
              fill="#fff" font-size="11" text-anchor="middle" font-weight="bold">
          ${this.truncate(iface.name, 12)}
        </text>
        <text x="${x + (ifaceWidth - 10) / 2}" y="${y + 30}"
              fill="#c7d2fe" font-size="10" text-anchor="middle">
          ${fieldCount} 字段
        </text>
      `;

      // Draw system badge
      nodes += `
        <rect x="${x}" y="${y + nodeHeight + 5}" width="${ifaceWidth - 10}" height="18"
              rx="3" fill="#e0e7ff" stroke="#a5b4fc" stroke-width="1"/>
        <text x="${x + (ifaceWidth - 10) / 2}" y="${y + nodeHeight + 17}"
              fill="#4338ca" font-size="9" text-anchor="middle">
          ${iface.system || 'Unknown'}
        </text>
      `;
    }

    // Draw simple field connections (just show some sample connections)
    let connections = '';
    const sampleMatches = matches.slice(0, 10); // Limit to first 10 for readability
    for (let i = 0; i < sampleMatches.length; i++) {
      const m = sampleMatches[i];
      const sourceIdx = interfaces.findIndex((iface) => iface.id === m.sourceField.name || iface.name === m.sourceField.name);
      const targetIdx = interfaces.findIndex((iface) => iface.id === m.targetField.name || iface.name === m.targetField.name);

      if (sourceIdx >= 0 && targetIdx >= 0 && sourceIdx !== targetIdx) {
        const x1 = 40 + sourceIdx * ifaceWidth + (ifaceWidth - 10) / 2;
        const y1 = 30 + nodeHeight;
        const x2 = 40 + targetIdx * ifaceWidth + (ifaceWidth - 10) / 2;
        const y2 = 30 + nodeHeight;

        const lineColor = m.matchType === 'EXACT' ? '#10b981' : m.matchType === 'SIMILAR' ? '#f59e0b' : '#6b7280';
        connections += `
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
                stroke="${lineColor}" stroke-width="1.5" stroke-dasharray="4,2" opacity="0.7"/>
        `;
      }
    }

    return `
      <div style="overflow-x:auto;">
        <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
          ${connections}
          ${nodes}
        </svg>
        <div style="display:flex;gap:16px;margin-top:8px;font-size:11px;justify-content:center;">
          <span style="display:flex;align-items:center;gap:4px;">
            <span style="display:inline-block;width:20px;height:2px;background:#10b981;"></span> 精确匹配
          </span>
          <span style="display:flex;align-items:center;gap:4px;">
            <span style="display:inline-block;width:20px;height:2px;background:#f59e0b;border-style:dashed;"></span> 相似匹配
          </span>
          <span style="display:flex;align-items:center;gap:4px;">
            <span style="display:inline-block;width:20px;height:2px;background:#6b7280;border-style:dotted;"></span> 其他
          </span>
        </div>
      </div>
    `;
  }

  /**
   * Generate the detailed discrepancy list HTML
   */
  generateDiscrepancyList(discrepancies: Discrepancy[]): string {
    if (discrepancies.length === 0) {
      return '<p style="text-align:center;color:#666;padding:20px;">未检测到差异</p>';
    }

    const items = discrepancies.map((d, idx) => {
      const severityColor = SEVERITY_COLORS[d.severity];
      const typeLabel = DISCREPANCY_TYPE_LABELS[d.discrepancyType] || d.discrepancyType;
      const sevLabel = SEVERITY_LABELS[d.severity];

      return `
        <div class="discrepancy-item" style="border-left:3px solid ${severityColor};margin:8px 0;padding:12px;background:#fff;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px;">
            <div>
              <span class="severity-badge" style="background:${severityColor};color:#fff;padding:2px 8px;border-radius:10px;font-size:11px;">${sevLabel}</span>
              <span style="margin-left:8px;font-size:12px;color:#666;">${typeLabel}</span>
            </div>
            <span style="font-size:11px;color:#999;">#${idx + 1}</span>
          </div>
          <div style="font-size:13px;margin-bottom:8px;">
            <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${d.field1.name}</code>
            <span style="margin:0 8px;color:#666;">↔</span>
            <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${d.field2.name}</code>
          </div>
          <div style="font-size:12px;color:#374151;margin-bottom:8px;">${d.description}</div>
          <div style="font-size:11px;color:#6b7280;">
            影响接口: ${d.affectedInterfaces.join(' → ')}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="discrepancy-list" style="max-height:500px;overflow-y:auto;">
        ${items}
      </div>
    `;
  }

  /**
   * Generate priority view HTML
   */
  generatePriorityView(discrepancies: Discrepancy[]): string {
    if (discrepancies.length === 0) {
      return '<p style="text-align:center;color:#666;padding:20px;">无差异记录</p>';
    }

    const sorter = new PrioritySorter();
    const priorityReport = sorter.generatePriorityReport(discrepancies);
    const { priorityScores, bySeverity, totalEstimatedEffort } = priorityReport;

    // Generate priority list items
    const items = priorityScores.map((ps) => {
      const d = ps.discrepancy;
      const severityColor = SEVERITY_COLORS[d.severity];
      const typeLabel = DISCREPANCY_TYPE_LABELS[d.discrepancyType] || d.discrepancyType;
      const sevLabel = SEVERITY_LABELS[d.severity];

      // Effort badge color
      let effortColor = '#28a745';
      if (ps.fixEffort >= 7) effortColor = '#dc3545';
      else if (ps.fixEffort >= 4) effortColor = '#ffc107';

      return `
        <div class="priority-item" style="border-left:3px solid ${severityColor};margin:8px 0;padding:12px;background:#fff;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="background:#4f46e5;color:#fff;width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:bold;">${ps.priority}</span>
              <span class="severity-badge" style="background:${severityColor};color:#fff;padding:2px 8px;border-radius:10px;font-size:11px;">${sevLabel}</span>
              <span style="font-size:12px;color:#666;">${typeLabel}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:11px;color:#666;">影响: ${ps.impactScore.toFixed(1)}</span>
              <span style="font-size:11px;padding:2px 6px;border-radius:4px;background:${effortColor};color:#fff;">修复代价: ${ps.fixEffort}</span>
            </div>
          </div>
          <div style="font-size:13px;margin-bottom:8px;">
            <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${d.field1.name}</code>
            <span style="margin:0 8px;color:#666;">↔</span>
            <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${d.field2.name}</code>
          </div>
          <div style="font-size:12px;color:#374151;margin-bottom:8px;">${d.description}</div>
          <div style="font-size:11px;color:#6b7280;">
            影响接口: ${d.affectedInterfaces.join(' → ')}
          </div>
        </div>
      `;
    }).join('');

    // Summary cards
    const summaryCards = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:16px;">
        <div style="background:#fff;padding:12px;border-radius:8px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">总差异数</div>
          <div style="font-size:24px;font-weight:bold;color:#4f46e5;">${discrepancies.length}</div>
        </div>
        <div style="background:#fff;padding:12px;border-radius:8px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">预估总代价</div>
          <div style="font-size:24px;font-weight:bold;color:#dc3545;">${totalEstimatedEffort}</div>
        </div>
        <div style="background:#fff;padding:12px;border-radius:8px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">严重</div>
          <div style="font-size:24px;font-weight:bold;color:#dc3545;">${bySeverity.ERROR || 0}</div>
        </div>
        <div style="background:#fff;padding:12px;border-radius:8px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">警告</div>
          <div style="font-size:24px;font-weight:bold;color:#ffc107;">${bySeverity.WARNING || 0}</div>
        </div>
      </div>
    `;

    return `
      ${summaryCards}
      <div style="font-size:12px;color:#666;margin-bottom:12px;">
        优先级说明：优先级根据「影响范围 × 严重程度 / 修复代价」计算，数值越小越应优先处理
      </div>
      <div class="priority-list" style="max-height:500px;overflow-y:auto;">
        ${items}
      </div>
    `;
  }

  /**
   * Generate complete HTML report
   */
  generateFullHtml(report: DiscrepancyReport): string {
    const styles = this.options.includeStyles ? this.embedStyles('') : '';
    const scripts = this.options.includeScripts ? this.embedScripts('') : '';

    const summary = report.summary;
    const interfaces = report.interfaces;
    const discrepancies = report.discrepancies;
    const impactChains = report.impactChains;

    // Extract semantic matches from discrepancies
    const semanticMatches: SemanticMatch[] = discrepancies
      .filter((d) => d.semanticMatch)
      .map((d) => d.semanticMatch!);

    const severityChart = this.generateSeverityChart(discrepancies);
    const typeChart = this.generateTypeDistributionChart(discrepancies);
    const matrix = this.generateDiscrepancyMatrix(interfaces, discrepancies);
    const lineage = this.generateFieldLineageSvg(interfaces, semanticMatches);
    const discrepancyList = this.generateDiscrepancyList(discrepancies);
    const priorityView = this.generatePriorityView(discrepancies);

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.options.title}</title>
  ${styles}
</head>
<body>
  <div class="container">
    <header class="report-header">
      <h1>🩺 ${this.options.title}</h1>
      <p class="report-meta">
        生成时间: ${new Date(report.generatedAt).toLocaleString('zh-CN')} |
        版本: ${report.version}
      </p>
    </header>

    <div class="summary-cards">
      <div class="card summary-card">
        <div class="card-title">总差异数</div>
        <div class="card-value">${summary.totalDiscrepancies}</div>
      </div>
      <div class="card summary-card">
        <div class="card-title">严重</div>
        <div class="card-value" style="color:#dc3545;">${summary.bySeverity.ERROR}</div>
      </div>
      <div class="card summary-card">
        <div class="card-title">警告</div>
        <div class="card-value" style="color:#ffc107;">${summary.bySeverity.WARNING}</div>
      </div>
      <div class="card summary-card">
        <div class="card-title">建议</div>
        <div class="card-value" style="color:#28a745;">${summary.bySeverity.SUGGESTION}</div>
      </div>
      <div class="card summary-card">
        <div class="card-title">高风险影响链</div>
        <div class="card-value" style="color:#dc3545;">${summary.highRiskImpactCount}</div>
      </div>
    </div>

    <div class="tabs">
      <button class="tab-btn active" onclick="showTab('overview')">总览</button>
      <button class="tab-btn" onclick="showTab('matrix')">差异矩阵</button>
      <button class="tab-btn" onclick="showTab('lineage')">字段血缘</button>
      <button class="tab-btn" onclick="showTab('list')">差异详情</button>
      <button class="tab-btn" onclick="showTab('priority')">优先级视图</button>
    </div>

    <div id="tab-overview" class="tab-content active">
      <div class="charts-grid">
        <div class="card">
          <h3>风险等级分布</h3>
          ${severityChart}
        </div>
        <div class="card">
          <h3>差异类型分布</h3>
          ${typeChart}
        </div>
      </div>
      <div class="card" style="margin-top:16px;">
        <h3>接口概览</h3>
        <table class="data-table" style="width:100%;font-size:13px;">
          <thead>
            <tr>
              <th>接口名称</th>
              <th>系统</th>
              <th>类型</th>
              <th>字段数</th>
            </tr>
          </thead>
          <tbody>
            ${interfaces.map((iface) => `
              <tr>
                <td><strong>${iface.name}</strong></td>
                <td>${iface.system || '-'}</td>
                <td>${iface.type}</td>
                <td>${iface.fields.length}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div id="tab-matrix" class="tab-content">
      <div class="card">
        <h3>接口差异矩阵</h3>
        <p style="font-size:12px;color:#666;margin-bottom:12px;">矩阵中的数字表示两个接口之间的差异数量，颜色越深差异越多</p>
        ${matrix}
      </div>
    </div>

    <div id="tab-lineage" class="tab-content">
      <div class="card">
        <h3>字段血缘关系</h3>
        <p style="font-size:12px;color:#666;margin-bottom:12px;">线条连接具有语义关联的字段</p>
        ${lineage}
      </div>
    </div>

    <div id="tab-list" class="tab-content">
      <div class="card">
        <h3>差异详情列表</h3>
        ${discrepancyList}
      </div>
    </div>

    <div id="tab-priority" class="tab-content">
      <div class="card">
        <h3>修复优先级清单</h3>
        <p style="font-size:12px;color:#666;margin-bottom:12px;">按影响范围和修复代价综合计算优先级，建议按顺序处理</p>
        ${priorityView}
      </div>
    </div>

    ${impactChains.length > 0 ? `
    <div class="card" style="margin-top:16px;">
      <h3>⚠️ 高风险影响链</h3>
      <div style="font-size:12px;color:#666;margin-bottom:12px;">
        以下差异可能导致下游系统数据异常，请优先处理
      </div>
      ${impactChains.map((chain, idx) => `
        <div style="border-left:3px solid #dc3545;margin:8px 0;padding:12px;background:#fff;border-radius:4px;">
          <div style="font-weight:bold;margin-bottom:4px;">影响链 #${idx + 1}: ${chain.riskLevel}</div>
          <div style="font-size:13px;margin-bottom:4px;">${chain.impactDescription}</div>
          <div style="font-size:11px;color:#666;">受影响: ${chain.impactedDownstream.join(', ')}</div>
        </div>
      `).join('')}
    </div>
    ` : ''}

    <footer class="report-footer">
      <p>由 Interface Semantics Checker 自动生成</p>
    </footer>
  </div>

  ${scripts}
</body>
</html>`;
  }

  /**
   * Embed CSS styles
   */
  embedStyles(_html: string): string {
    return `<style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #f3f4f6;
      color: #1f2937;
      line-height: 1.5;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 20px;
    }
    .report-header {
      background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
      color: #fff;
      padding: 24px;
      border-radius: 12px;
      margin-bottom: 20px;
    }
    .report-header h1 {
      font-size: 24px;
      margin-bottom: 8px;
    }
    .report-meta {
      font-size: 13px;
      opacity: 0.9;
    }
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }
    .card {
      background: #fff;
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    .summary-card {
      text-align: center;
    }
    .card-title {
      font-size: 12px;
      color: #6b7280;
      margin-bottom: 4px;
    }
    .card-value {
      font-size: 28px;
      font-weight: 700;
      color: #1f2937;
    }
    .card h3 {
      font-size: 14px;
      color: #374151;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e5e7eb;
    }
    .charts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 16px;
      background: #fff;
      padding: 4px;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    .tab-btn {
      flex: 1;
      padding: 10px 16px;
      border: none;
      background: transparent;
      cursor: pointer;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      color: #6b7280;
      transition: all 0.2s;
    }
    .tab-btn:hover {
      background: #f3f4f6;
    }
    .tab-btn.active {
      background: #4f46e5;
      color: #fff;
    }
    .tab-content {
      display: none;
    }
    .tab-content.active {
      display: block;
    }
    .data-table {
      border-collapse: collapse;
    }
    .data-table th,
    .data-table td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid #e5e7eb;
    }
    .data-table th {
      background: #f9fafb;
      font-weight: 600;
      color: #374151;
      font-size: 12px;
    }
    .data-table tr:hover {
      background: #f9fafb;
    }
    .matrix-table th,
    .matrix-table td {
      padding: 8px;
      border: 1px solid #e5e7eb;
    }
    .matrix-table th {
      background: #f9fafb;
      font-weight: 600;
      font-size: 11px;
    }
    .report-footer {
      text-align: center;
      padding: 20px;
      color: #9ca3af;
      font-size: 12px;
    }
    .discrepancy-item {
      transition: box-shadow 0.2s;
    }
    .discrepancy-item:hover {
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    @media (max-width: 768px) {
      .charts-grid {
        grid-template-columns: 1fr;
      }
      .summary-cards {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    </style>`;
  }

  /**
   * Embed JavaScript for interactivity
   */
  embedScripts(_html: string): string {
    return `<script>
    function showTab(tabId) {
      document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
      document.getElementById('tab-' + tabId).classList.add('active');
      event.target.classList.add('active');
    }

    function showMatrixDetail(source, target, count) {
      if (count > 0) {
        alert(source + ' 与 ' + target + ' 之间有 ' + count + ' 个差异\\n请在"差异详情"标签页查看具体内容');
      }
    }

    // Sort discrepancy list
    function sortDiscrepancies(criteria) {
      const list = document.querySelector('.discrepancy-list');
      const items = Array.from(list.children);
      items.sort((a, b) => {
        const sevOrder = { ERROR: 0, WARNING: 1, SUGGESTION: 2 };
        if (criteria === 'severity') {
          const sevA = a.querySelector('.severity-badge').textContent.trim();
          const sevB = b.querySelector('.severity-badge').textContent.trim();
          return sevOrder[sevA] - sevOrder[sevB];
        }
        return 0;
      });
      items.forEach(item => list.appendChild(item));
    }
    </script>`;
  }

  /**
   * Truncate text with ellipsis
   */
  private truncate(str: string, maxLen: number): string {
    if (str.length <= maxLen) return str;
    return str.substring(0, maxLen - 1) + '…';
  }

  /**
   * Get heat map color based on intensity (0-1)
   */
  private getHeatColor(intensity: number): string {
    // Green -> Yellow -> Red
    if (intensity < 0.5) {
      const r = Math.round(255 * (intensity * 2));
      const g = 200;
      return `rgb(${r}, ${g}, 0)`;
    } else {
      const r = 255;
      const g = Math.round(200 * (1 - (intensity - 0.5) * 2));
      return `rgb(${r}, ${g}, 0)`;
    }
  }
}

export default HtmlReportGenerator;
