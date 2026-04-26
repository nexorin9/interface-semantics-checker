/**
 * Parser Dispatcher - Unified interface for parsing multiple file types
 * Automatically detects file type and routes to appropriate parser
 * Supports directory batch parsing with parallel processing
 */

import { readFile, readdir } from 'fs/promises';
import { join, extname, basename } from 'path';
import { WsdlParser } from './wsdl/WsdlParser.js';
import { JsonSchemaParser } from './json-schema/JsonSchemaParser.js';
import { DicomIodParser } from './dicom/DicomIodParser.js';
import type { InterfaceDefinition } from '../types/index.js';

/** Default timeout for parsing a single file (ms) */
const DEFAULT_PARSE_TIMEOUT = 30000;

/** Maximum concurrent file parsing operations */
const DEFAULT_CONCURRENCY = 4;

/** Supported parser types */
export type ParserType = 'WSDL' | 'JSON_SCHEMA' | 'DICOM' | 'UNKNOWN';

/** File type detection result */
export interface FileTypeDetection {
  type: ParserType;
  confidence: number; // 0-1, how confident we are in the detection
  reason: string;
}

/**
 * Parser Dispatcher
 * Routes files to appropriate parsers based on content/extension
 */
export class ParserDispatcher {
  private wsdlParser: WsdlParser;
  private jsonSchemaParser: JsonSchemaParser;
  private dicomParser: DicomIodParser;
  private parallel: number;
  private timeout: number;
  private verbose: boolean;

  /** Track parsing errors for reporting */
  private parsingErrors: Array<{ file: string; error: string; timestamp: Date }> = [];

  constructor(options?: { parallel?: number; timeout?: number; verbose?: boolean }) {
    this.wsdlParser = new WsdlParser();
    this.jsonSchemaParser = new JsonSchemaParser();
    this.dicomParser = new DicomIodParser();
    this.parallel = options?.parallel ?? DEFAULT_CONCURRENCY;
    this.timeout = options?.timeout ?? DEFAULT_PARSE_TIMEOUT;
    this.verbose = options?.verbose ?? false;
  }

  /**
   * Update parallel processing settings
   */
  setParallelSettings(parallel: number, timeout?: number): void {
    this.parallel = Math.max(1, Math.min(parallel, 32)); // Clamp between 1 and 32
    if (timeout !== undefined) {
      this.timeout = timeout;
    }
  }

  /**
   * Get parsing errors that occurred during directory parsing
   */
  getParsingErrors(): Array<{ file: string; error: string; timestamp: Date }> {
    return [...this.parsingErrors];
  }

  /**
   * Clear parsing errors
   */
  clearParsingErrors(): void {
    this.parsingErrors = [];
  }

  /**
   * Get supported file extensions
   */
  getSupportedExtensions(): string[] {
    return [
      // WSDL
      '.wsdl', '.xml',
      // JSON Schema / OpenAPI
      '.json', '.json-schema', '.openapi',
      // YAML (OpenAPI)
      '.yaml', '.yml',
      // DICOM IOD
      '.dicom', '.iod', '.json'
    ];
  }

  /**
   * Detect file type based on content and filename
   */
  detectFileType(content: string, fileName: string): FileTypeDetection {
    const ext = extname(fileName).toLowerCase();
    const baseName = basename(fileName).toLowerCase();

    // Check by extension first (fast path)
    if (ext === '.wsdl' || baseName.includes('wsdl')) {
      if (this.wsdlParser.canParse(content)) {
        return { type: 'WSDL', confidence: 0.95, reason: 'WSDL file extension and valid WSDL content' };
      }
      return { type: 'WSDL', confidence: 0.7, reason: 'WSDL file extension' };
    }

    if (ext === '.xml') {
      if (this.wsdlParser.canParse(content)) {
        return { type: 'WSDL', confidence: 0.9, reason: 'XML content parsed as WSDL' };
      }
    }

    if (ext === '.dicom' || ext === '.iod') {
      if (this.dicomParser.canParse(content)) {
        return { type: 'DICOM', confidence: 0.95, reason: 'DICOM IOD file extension and valid content' };
      }
      return { type: 'DICOM', confidence: 0.7, reason: 'DICOM IOD file extension' };
    }

    // JSON-based formats
    if (ext === '.json' || ext === '.yaml' || ext === '.yml' ||
        ext === '.json-schema' || ext === '.openapi') {
      // Try JSON Schema first (more common)
      if (this.jsonSchemaParser.canParse(content)) {
        // Check if it's OpenAPI vs plain JSON Schema
        try {
          const parsed = JSON.parse(content);
          if (parsed.openapi || parsed.swagger) {
            return { type: 'JSON_SCHEMA', confidence: 0.95, reason: 'OpenAPI specification detected' };
          }
          return { type: 'JSON_SCHEMA', confidence: 0.85, reason: 'Valid JSON Schema content' };
        } catch {
          return { type: 'JSON_SCHEMA', confidence: 0.6, reason: 'JSON file extension' };
        }
      }

      // Try DICOM
      if (this.dicomParser.canParse(content)) {
        return { type: 'DICOM', confidence: 0.85, reason: 'DICOM IOD content in JSON format' };
      }
    }

    // Fallback: try content-based detection
    if (this.wsdlParser.canParse(content)) {
      return { type: 'WSDL', confidence: 0.8, reason: 'Content detected as WSDL' };
    }

    if (this.jsonSchemaParser.canParse(content)) {
      return { type: 'JSON_SCHEMA', confidence: 0.8, reason: 'Content detected as JSON Schema' };
    }

    if (this.dicomParser.canParse(content)) {
      return { type: 'DICOM', confidence: 0.8, reason: 'Content detected as DICOM IOD' };
    }

    return { type: 'UNKNOWN', confidence: 0, reason: 'Unable to detect file type' };
  }

  /**
   * Parse a file into InterfaceDefinition array with timeout support
   */
  async parseFile(filePath: string): Promise<InterfaceDefinition[]> {
    try {
      const result = await Promise.race([
        this.doParseFile(filePath),
        new Promise<InterfaceDefinition[]>((_, reject) =>
          setTimeout(() => reject(new Error(`Timeout parsing ${filePath} (${this.timeout}ms)`)), this.timeout)
        )
      ]);
      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.parsingErrors.push({
        file: filePath,
        error: errorMessage,
        timestamp: new Date()
      });
      if (this.verbose) {
        console.warn(`[ParserDispatcher] Skipping ${filePath}: ${errorMessage}`);
      }
      return [];
    }
  }

  /**
   * Internal file parsing logic
   */
  private async doParseFile(filePath: string): Promise<InterfaceDefinition[]> {
    const content = await readFile(filePath, 'utf-8');
    const fileName = basename(filePath);

    const detection = this.detectFileType(content, fileName);

    if (detection.type === 'UNKNOWN') {
      if (this.verbose) {
        console.warn(`[ParserDispatcher] Unable to parse file: ${filePath} - ${detection.reason}`);
      }
      return [];
    }

    const sourceName = this.inferSystemFromPath(filePath);

    switch (detection.type) {
      case 'WSDL':
        return this.wsdlParser.parse(content, sourceName);
      case 'JSON_SCHEMA':
        try {
          const jsonContent = JSON.parse(content);
          return this.jsonSchemaParser.parse(jsonContent, sourceName);
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : String(e);
          this.parsingErrors.push({ file: filePath, error: `JSON parse error: ${errorMessage}`, timestamp: new Date() });
          if (this.verbose) {
            console.warn(`[ParserDispatcher] Failed to parse JSON in ${filePath}:`, e);
          }
          return [];
        }
      case 'DICOM':
        try {
          const jsonContent = JSON.parse(content);
          return this.dicomParser.parse(jsonContent, sourceName);
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : String(e);
          this.parsingErrors.push({ file: filePath, error: `DICOM JSON parse error: ${errorMessage}`, timestamp: new Date() });
          if (this.verbose) {
            console.warn(`[ParserDispatcher] Failed to parse DICOM JSON in ${filePath}:`, e);
          }
          return [];
        }
      default:
        return [];
    }
  }

  /**
   * Parse all files in a directory recursively with parallel processing
   */
  async parseDirectory(dirPath: string, recursive: boolean = true): Promise<InterfaceDefinition[]> {
    // Clear any previous errors
    this.clearParsingErrors();

    // First, collect all file paths
    const filePaths = await this.collectFiles(dirPath, recursive);

    if (this.verbose) {
      console.log(`[ParserDispatcher] Found ${filePaths.length} files to parse (parallel: ${this.parallel})`);
    }

    // Process files in parallel chunks
    const allInterfaces: InterfaceDefinition[] = [];
    const chunkSize = this.parallel;

    for (let i = 0; i < filePaths.length; i += chunkSize) {
      const chunk = filePaths.slice(i, i + chunkSize);
      const startIdx = i;

      if (this.verbose) {
        console.log(`[ParserDispatcher] Processing chunk ${Math.floor(startIdx / chunkSize) + 1}/${Math.ceil(filePaths.length / chunkSize)} (${chunk.length} files)`);
      }

      // Process chunk in parallel
      const chunkResults = await Promise.all(
        chunk.map(filePath => this.parseFile(filePath))
      );

      // Flatten results
      for (const interfaces of chunkResults) {
        allInterfaces.push(...interfaces);
      }
    }

    if (this.verbose) {
      const errorCount = this.parsingErrors.length;
      if (errorCount > 0) {
        console.log(`[ParserDispatcher] Completed with ${errorCount} parsing errors (see getParsingErrors() for details)`);
      }
    }

    return allInterfaces;
  }

  /**
   * Collect all supported file paths from a directory
   */
  private async collectFiles(dirPath: string, recursive: boolean): Promise<string[]> {
    const filePaths: string[] = [];
    const supportedExts = this.getSupportedExtensions();

    try {
      const entries = await readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(dirPath, entry.name);

        if (entry.isDirectory() && recursive) {
          // Recurse into subdirectories
          const subFiles = await this.collectFiles(fullPath, true);
          filePaths.push(...subFiles);
        } else if (entry.isFile()) {
          // Check if file has supported extension
          const ext = extname(entry.name).toLowerCase();
          if (supportedExts.includes(ext) || entry.name.endsWith('.wsdl')) {
            filePaths.push(fullPath);
          }
        }
      }
    } catch (error) {
      console.error(`[ParserDispatcher] Error reading directory ${dirPath}:`, error);
    }

    return filePaths;
  }

  /**
   * Parse content directly with specified type
   */
  parseContent(content: string, type: ParserType, sourceName?: string): InterfaceDefinition[] {
    switch (type) {
      case 'WSDL':
        return this.wsdlParser.parse(content, sourceName);
      case 'JSON_SCHEMA':
        try {
          const jsonContent = JSON.parse(content);
          return this.jsonSchemaParser.parse(jsonContent, sourceName);
        } catch {
          return [];
        }
      case 'DICOM':
        try {
          const jsonContent = JSON.parse(content);
          return this.dicomParser.parse(jsonContent, sourceName);
        } catch {
          return [];
        }
      default:
        return [];
    }
  }

  /**
   * Infer system name from file path
   */
  private inferSystemFromPath(filePath: string): string {
    const upper = filePath.toUpperCase();
    if (upper.includes('HIS')) return 'HIS';
    if (upper.includes('LIS')) return 'LIS';
    if (upper.includes('PACS')) return 'PACS';
    if (upper.includes('RIS')) return 'RIS';
    if (upper.includes('EMR')) return 'EMR';
    if (upper.includes('CIS')) return 'CIS';
    return 'UNKNOWN';
  }

  /**
   * Get statistics about parsed interfaces
   */
  getStatistics(interfaces: InterfaceDefinition[]): {
    total: number;
    bySystem: Record<string, number>;
    byType: Record<string, number>;
  } {
    const stats = {
      total: interfaces.length,
      bySystem: {} as Record<string, number>,
      byType: {} as Record<string, number>,
    };

    for (const iface of interfaces) {
      stats.bySystem[iface.system] = (stats.bySystem[iface.system] || 0) + 1;
      stats.byType[iface.type] = (stats.byType[iface.type] || 0) + 1;
    }

    return stats;
  }
}
