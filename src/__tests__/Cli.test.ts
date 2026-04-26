/**
 * CLI Module Tests
 */

import { describe, test, expect } from 'vitest';
import { parseArgs, displayHelp, displayVersion, CLI } from '../cli/index.js';

describe('CLI Module', () => {
  describe('parseArgs', () => {
    test('should parse --input argument', () => {
      const args = parseArgs(['node', 'cli', '--input', '/path/to/input']);
      expect(args.input).toBe('/path/to/input');
    });

    test('should parse -i shorthand', () => {
      const args = parseArgs(['node', 'cli', '-i', '/path/to/input']);
      expect(args.input).toBe('/path/to/input');
    });

    test('should parse --output argument', () => {
      const args = parseArgs(['node', 'cli', '--output', '/path/to/output']);
      expect(args.output).toBe('/path/to/output');
    });

    test('should parse -o shorthand', () => {
      const args = parseArgs(['node', 'cli', '-o', '/path/to/output']);
      expect(args.output).toBe('/path/to/output');
    });

    test('should parse --format with comma-separated values', () => {
      const args = parseArgs(['node', 'cli', '--format', 'json,csv,html']);
      expect(args.format).toEqual(['json', 'csv', 'html']);
    });

    test('should parse --threshold', () => {
      const args = parseArgs(['node', 'cli', '--threshold', '0.8']);
      expect(args.threshold).toBe(0.8);
    });

    test('should parse -t shorthand', () => {
      const args = parseArgs(['node', 'cli', '-t', '0.75']);
      expect(args.threshold).toBe(0.75);
    });

    test('should parse --parallel', () => {
      const args = parseArgs(['node', 'cli', '--parallel', '8']);
      expect(args.parallel).toBe(8);
    });

    test('should parse -p shorthand', () => {
      const args = parseArgs(['node', 'cli', '-p', '4']);
      expect(args.parallel).toBe(4);
    });

    test('should parse --verbose flag', () => {
      const args = parseArgs(['node', 'cli', '--verbose']);
      expect(args.verbose).toBe(true);
    });

    test('should parse -v shorthand', () => {
      const args = parseArgs(['node', 'cli', '-v']);
      expect(args.verbose).toBe(true);
    });

    test('should parse --repl flag', () => {
      const args = parseArgs(['node', 'cli', '--repl']);
      expect(args.repl).toBe(true);
    });

    test('should parse -r shorthand', () => {
      const args = parseArgs(['node', 'cli', '-r']);
      expect(args.repl).toBe(true);
    });

    test('should parse --export-fixes flag', () => {
      const args = parseArgs(['node', 'cli', '--export-fixes']);
      expect(args.exportFixes).toBe(true);
    });

    test('should parse -e shorthand', () => {
      const args = parseArgs(['node', 'cli', '-e']);
      expect(args.exportFixes).toBe(true);
    });

    test('should parse --help flag', () => {
      const args = parseArgs(['node', 'cli', '--help']);
      expect(args.help).toBe(true);
    });

    test('should parse -h shorthand', () => {
      const args = parseArgs(['node', 'cli', '-h']);
      expect(args.help).toBe(true);
    });

    test('should parse --version flag', () => {
      const args = parseArgs(['node', 'cli', '--version']);
      expect(args.version).toBe(true);
    });

    test('should parse multiple arguments', () => {
      const args = parseArgs([
        'node',
        'cli',
        '--input',
        '/path/to/input',
        '--output',
        '/path/to/output',
        '--threshold',
        '0.85',
        '--verbose',
      ]);
      expect(args.input).toBe('/path/to/input');
      expect(args.output).toBe('/path/to/output');
      expect(args.threshold).toBe(0.85);
      expect(args.verbose).toBe(true);
    });

    test('should return empty object for no arguments', () => {
      const args = parseArgs(['node', 'cli']);
      expect(args).toEqual({});
    });
  });

  describe('CLI class', () => {
    test('should create CLI instance with args', () => {
      const cli = new CLI({ input: '/test', verbose: true });
      expect(cli.getArgs()).toEqual({ input: '/test', verbose: true });
    });

    test('should check if arg exists', () => {
      const cli = new CLI({ input: '/test' });
      expect(cli.hasArg('input')).toBe(true);
      expect(cli.hasArg('output')).toBe(false);
    });

    test('should get arg value', () => {
      const cli = new CLI({ input: '/test', threshold: 0.8 });
      expect(cli.getArg('input')).toBe('/test');
      expect(cli.getArg('threshold')).toBe(0.8);
    });
  });

  describe('displayHelp', () => {
    test('should not throw when called', () => {
      expect(() => displayHelp()).not.toThrow();
    });
  });

  describe('displayVersion', () => {
    test('should not throw when called', () => {
      expect(() => displayVersion()).not.toThrow();
    });
  });
});
