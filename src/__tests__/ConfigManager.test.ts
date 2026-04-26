/**
 * Unit tests for ConfigManager
 * These tests verify configuration loading and merging logic
 */

import { ConfigManager, DEFAULT_CONFIG } from '../types/Config.js';

function runTests(): void {
  console.log('Running ConfigManager tests...\n');

  // Test 1: Default config
  const manager1 = new ConfigManager();
  const config1 = manager1.loadConfig();
  console.assert(config1.input === DEFAULT_CONFIG.input, 'Test 1 failed: default input');
  console.assert(config1.output === DEFAULT_CONFIG.output, 'Test 1 failed: default output');
  console.log('✓ Test 1: Default config loaded correctly');

  // Test 2: CLI args merge
  const manager2 = new ConfigManager();
  const config2 = manager2.loadConfig({
    input: '/custom/path',
    output: '/custom/output',
    threshold: 0.9,
    verbose: true,
  });
  console.assert(config2.input === '/custom/path', 'Test 2 failed: CLI input');
  console.assert(config2.output === '/custom/output', 'Test 2 failed: CLI output');
  console.assert(config2.rules.similarityThreshold === 0.9, 'Test 2 failed: threshold');
  console.assert(config2.verbose === true, 'Test 2 failed: verbose');
  console.log('✓ Test 2: CLI args merged correctly');

  // Test 3: Rule config
  const manager3 = new ConfigManager();
  manager3.loadConfig();
  const rules = manager3.getRuleConfig();
  console.assert(rules.similarityThreshold > 0, 'Test 3 failed: rules threshold');
  console.assert(Array.isArray(rules.requiredFields), 'Test 3 failed: requiredFields is array');
  console.assert(rules.requiredFields.length > 0, 'Test 3 failed: requiredFields not empty');
  console.log('✓ Test 3: Rule config retrieved correctly');

  // Test 4: Alias map with Chinese synonyms
  const manager4 = new ConfigManager();
  manager4.loadConfig();
  const aliasMap = manager4.getAliasMap();
  console.assert(aliasMap.patientid.includes('就诊ID'), 'Test 4 failed: patientId alias');
  console.assert(aliasMap.patientid.includes('patientId'), 'Test 4 failed: patientId english');
  console.assert(aliasMap.visitid.includes('门诊ID'), 'Test 4 failed: visitId alias');
  console.assert(aliasMap.specimenid.includes('标本ID'), 'Test 4 failed: specimenId alias');
  console.log('✓ Test 4: Alias map with Chinese synonyms correct');

  // Test 5: Whitelist
  const manager5 = new ConfigManager();
  manager5.loadConfig();
  const whitelist = manager5.getWhitelist();
  console.assert(whitelist.interfaces.length === 0, 'Test 5 failed: default interfaces empty');
  console.assert(whitelist.exclude.length === 0, 'Test 5 failed: default exclude empty');
  console.log('✓ Test 5: Whitelist defaults correct');

  // Test 6: Threshold bounds
  console.assert(DEFAULT_CONFIG.rules.similarityThreshold >= 0, 'Test 6 failed: threshold >= 0');
  console.assert(DEFAULT_CONFIG.rules.similarityThreshold <= 1, 'Test 6 failed: threshold <= 1');
  console.assert(DEFAULT_CONFIG.rules.ambiguousThreshold >= 0, 'Test 6 failed: ambiguous >= 0');
  console.assert(DEFAULT_CONFIG.rules.ambiguousThreshold <= 1, 'Test 6 failed: ambiguous <= 1');
  console.log('✓ Test 6: Similarity thresholds in valid range');

  // Test 7: Required fields
  console.assert(DEFAULT_CONFIG.rules.requiredFields.includes('patientId'), 'Test 7 failed: patientId required');
  console.assert(DEFAULT_CONFIG.rules.requiredFields.includes('visitId'), 'Test 7 failed: visitId required');
  console.log('✓ Test 7: Required fields contain expected entries');

  // Test 8: Discrepancy detection flags
  console.assert(DEFAULT_CONFIG.rules.enableNameMismatch === true, 'Test 8 failed: name mismatch enabled');
  console.assert(DEFAULT_CONFIG.rules.enableTypeMismatch === true, 'Test 8 failed: type mismatch enabled');
  console.assert(DEFAULT_CONFIG.rules.enableEnumMismatch === true, 'Test 8 failed: enum mismatch enabled');
  console.assert(DEFAULT_CONFIG.rules.enableSemanticMismatch === true, 'Test 8 failed: semantic mismatch enabled');
  console.log('✓ Test 8: All discrepancy detection types enabled');

  // Test 9: Parallel setting
  console.assert(DEFAULT_CONFIG.parallel > 0, 'Test 9 failed: parallel > 0');
  console.log('✓ Test 9: Parallel setting valid');

  // Test 10: Format array
  const manager10 = new ConfigManager();
  const config10 = manager10.loadConfig({ format: ['csv', 'html'] });
  console.assert(config10.format.length === 2, 'Test 10 failed: format length');
  console.assert(config10.format.includes('csv'), 'Test 10 failed: format includes csv');
  console.assert(config10.format.includes('html'), 'Test 10 failed: format includes html');
  console.log('✓ Test 10: Format array handled correctly');

  console.log('\n✅ All tests passed!');
}

runTests();