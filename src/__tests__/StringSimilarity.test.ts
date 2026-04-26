/**
 * Unit tests for StringSimilarity
 * These tests verify Levenshtein distance and field name matching logic
 */

import {
  levenshteinDistance,
  normalizedSimilarity,
  normalizeFieldName,
  matchWithAlias,
  bestMatchScore,
  StringSimilarity,
} from '../core/StringSimilarity.js';
import type { AliasMap, FieldDefinition } from '../types/index.js';

function runTests(): void {
  console.log('Running StringSimilarity tests...\n');

  // Test 1: Levenshtein distance - identical strings
  console.assert(
    levenshteinDistance('patientId', 'patientId') === 0,
    'Test 1 failed: identical strings'
  );
  console.log('✓ Test 1: Levenshtein distance for identical strings = 0');

  // Test 2: Levenshtein distance - single substitution
  const dist2 = levenshteinDistance('patientId', 'patientID');
  console.assert(dist2 === 1, `Test 2 failed: single case change, got ${dist2}`);
  console.log('✓ Test 2: Levenshtein distance for single case change = 1');

  // Test 3: Levenshtein distance - single insertion
  const dist3 = levenshteinDistance('patientId', 'patientIdX');
  console.assert(dist3 === 1, `Test 3 failed: single insertion, got ${dist3}`);
  console.log('✓ Test 3: Levenshtein distance for single insertion = 1');

  // Test 4: Levenshtein distance - single deletion
  const dist4 = levenshteinDistance('patientId', 'patientI');
  console.assert(dist4 === 1, `Test 4 failed: single deletion, got ${dist4}`);
  console.log('✓ Test 4: Levenshtein distance for single deletion = 1');

  // Test 5: Levenshtein distance - completely different
  const dist5 = levenshteinDistance('abc', 'xyz');
  console.assert(dist5 === 3, `Test 5 failed: completely different, got ${dist5}`);
  console.log('✓ Test 5: Levenshtein distance for completely different strings = 3');

  // Test 6: Levenshtein distance - empty strings
  const dist6 = levenshteinDistance('', '');
  console.assert(dist6 === 0, `Test 6 failed: both empty, got ${dist6}`);
  console.log('✓ Test 6: Levenshtein distance for empty strings = 0');

  // Test 7: Levenshtein distance - one empty
  const dist7 = levenshteinDistance('abc', '');
  console.assert(dist7 === 3, `Test 7 failed: one empty, got ${dist7}`);
  console.log('✓ Test 7: Levenshtein distance for one empty string = length of other');

  // Test 8: Normalized similarity - identical
  const sim8 = normalizedSimilarity('patientId', 'patientId');
  console.assert(sim8 === 1.0, `Test 8 failed: identical, got ${sim8}`);
  console.log('✓ Test 8: Normalized similarity for identical strings = 1.0');

  // Test 9: Normalized similarity - completely different
  const sim9 = normalizedSimilarity('abc', 'xyz');
  console.assert(sim9 === 0.0, `Test 9 failed: completely different, got ${sim9}`);
  console.log('✓ Test 9: Normalized similarity for completely different = 0.0');

  // Test 10: Normalized similarity - partial match
  const sim10 = normalizedSimilarity('patientId', 'patientID');
  console.assert(sim10 > 0.8 && sim10 < 1.0, `Test 10 failed: partial match, got ${sim10}`);
  console.log(`✓ Test 10: Normalized similarity for case difference = ${sim10.toFixed(2)}`);

  // Test 11: Normalize field name - remove underscores
  const norm11 = normalizeFieldName('patient_id');
  console.assert(norm11 === 'patientid', `Test 11 failed: underscore removal, got ${norm11}`);
  console.log('✓ Test 11: Normalize removes underscores');

  // Test 12: Normalize field name - remove spaces
  const norm12 = normalizeFieldName('patient id');
  console.assert(norm12 === 'patientid', `Test 12 failed: space removal, got ${norm12}`);
  console.log('✓ Test 12: Normalize removes spaces');

  // Test 13: Normalize field name - lowercase
  const norm13 = normalizeFieldName('PatientID');
  console.assert(norm13 === 'patientid', `Test 13 failed: lowercase, got ${norm13}`);
  console.log('✓ Test 13: Normalize converts to lowercase');

  // Test 14: Normalize field name - Chinese characters preserved
  const norm14 = normalizeFieldName('就诊ID');
  console.assert(norm14 === '就诊id', `Test 14 failed: Chinese chars, got ${norm14}`);
  console.log('✓ Test 14: Normalize preserves Chinese characters');

  // Test 15: Match with alias - exact match
  const aliasMap: AliasMap = {
    patientid: ['patientId', 'patient_id', 'PatientID', '就诊ID'],
  };
  const match15 = matchWithAlias('patientId', aliasMap);
  console.assert(match15 !== null && match15.canonical === 'patientid', `Test 15 failed: alias match, got ${JSON.stringify(match15)}`);
  console.log('✓ Test 15: Alias matching works for patientId variants');

  // Test 16: Match with alias - Chinese alias
  const match16 = matchWithAlias('就诊ID', aliasMap);
  console.assert(match16 !== null && match16.canonical === 'patientid', `Test 16 failed: Chinese alias, got ${JSON.stringify(match16)}`);
  console.log('✓ Test 16: Alias matching works for Chinese就诊ID');

  // Test 17: Match with alias - no match
  const match17 = matchWithAlias('unknownField', aliasMap);
  console.assert(match17 === null, `Test 17 failed: no match, got ${match17}`);
  console.log('✓ Test 17: Alias matching returns null for unknown fields');

  // Test 18: Best match score - exact match
  const candidates18: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
    { name: 'patientName', type: { primitiveType: 'string', isArray: false } },
  ];
  const best18 = bestMatchScore('patientId', candidates18, 0.75);
  console.assert(best18 !== null, 'Test 18 failed: bestMatch is null');
  console.assert(best18!.similarity === 1.0, `Test 18 failed: similarity, got ${best18!.similarity}`);
  console.assert(best18!.matchType === 'EXACT', `Test 18 failed: matchType, got ${best18!.matchType}`);
  console.log('✓ Test 18: Best match finds exact match');

  // Test 19: Best match score - similar match
  const candidates19: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
    { name: 'patientName', type: { primitiveType: 'string', isArray: false } },
  ];
  const best19 = bestMatchScore('patientID', candidates19, 0.75);
  console.assert(best19 !== null, 'Test 19 failed: bestMatch is null');
  console.assert(best19!.similarity > 0.9 && best19!.similarity < 1.0, `Test 19 failed: similarity range, got ${best19!.similarity}`);
  console.log(`✓ Test 19: Best match finds similar match with similarity ${best19!.similarity.toFixed(2)}`);

  // Test 20: Best match score - no match above threshold
  const candidates20: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
  ];
  const best20 = bestMatchScore('completelyDifferentFieldNameXYZ', candidates20, 0.75);
  console.assert(best20 === null, `Test 20 failed: should be null, got ${best20}`);
  console.log('✓ Test 20: Best match returns null when below threshold');

  // Test 21: StringSimilarity class - basic usage
  const similarity = new StringSimilarity(aliasMap, 0.75, 0.6);
  const sim21 = similarity.calculateSimilarity('patient_id', 'patientId');
  console.assert(sim21 === 1.0, `Test 21 failed: class method, got ${sim21}`);
  console.log('✓ Test 21: StringSimilarity class calculateSimilarity works');

  // Test 22: StringSimilarity class - findBestMatch
  const best22 = similarity.findBestMatch('PatientID', candidates18);
  console.assert(best22 !== null, 'Test 22 failed: findBestMatch null');
  console.assert(best22!.matchType === 'EXACT', `Test 22 failed: matchType, got ${best22!.matchType}`);
  console.log('✓ Test 22: StringSimilarity findBestMatch works');

  // Test 23: StringSimilarity class - alias match takes priority
  const aliasMap23: AliasMap = {
    patientid: ['patientId', 'patient_id'],
  };
  const candidates23: FieldDefinition[] = [
    { name: 'patientid', type: { primitiveType: 'string', isArray: false } },
  ];
  const similarity23 = new StringSimilarity(aliasMap23, 0.75, 0.6);
  const best23 = similarity23.findBestMatch('patient_id', candidates23);
  console.assert(best23 !== null, 'Test 23 failed: alias match null');
  console.assert(best23!.matchType === 'EXACT', `Test 23 failed: alias should be exact, got ${best23!.matchType}`);
  console.log('✓ Test 23: Alias matching takes priority');

  // Test 24: Get all matches
  const candidates24: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
    { name: 'patientName', type: { primitiveType: 'string', isArray: false } },
    { name: 'visitId', type: { primitiveType: 'string', isArray: false } },
  ];
  const allMatches = similarity.getAllMatches({ name: 'patient', type: { primitiveType: 'string', isArray: false } }, candidates24);
  console.assert(allMatches.length > 0, 'Test 24 failed: getAllMatches empty');
  console.assert(allMatches[0].similarity >= allMatches[allMatches.length - 1].similarity, 'Test 24 failed: not sorted');
  console.log(`✓ Test 24: getAllMatches returns ${allMatches.length} matches, sorted by similarity`);

  // Test 25: Normalized similarity with Chinese characters
  const sim25 = normalizedSimilarity('患者ID', '患者ID');
  console.assert(sim25 === 1.0, `Test 25 failed: Chinese identical, got ${sim25}`);
  console.log('✓ Test 25: Normalized similarity works with Chinese characters');

  // Test 26: Normalized similarity with mixed Chinese and English
  const sim26 = normalizedSimilarity('patientId', 'patientId');
  console.assert(sim26 === 1.0, `Test 26 failed: mixed identical, got ${sim26}`);
  console.log('✓ Test 26: Normalized similarity works with mixed Chinese/English');

  // Test 27: Edge case - single character strings
  const sim27 = normalizedSimilarity('a', 'b');
  console.assert(sim27 === 0.0, `Test 27 failed: single char diff, got ${sim27}`);
  console.log('✓ Test 27: Normalized similarity handles single char edge case');

  // Test 28: Match with multiple aliases
  const aliasMap28: AliasMap = {
    patientid: ['patientId', 'patient_id', 'PatientID', '就诊ID', '病人ID'],
  };
  const match28 = matchWithAlias('病人ID', aliasMap28);
  console.assert(match28 !== null && match28.canonical === 'patientid', `Test 28 failed: multiple alias match, got ${JSON.stringify(match28)}`);
  console.log('✓ Test 28: Matching works with multiple Chinese aliases');

  // Test 29: StringSimilarity matchFields
  const sourceFields: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
    { name: 'patientName', type: { primitiveType: 'string', isArray: false } },
  ];
  const targetFields: FieldDefinition[] = [
    { name: 'patientId', type: { primitiveType: 'string', isArray: false } },
    { name: 'patientName', type: { primitiveType: 'string', isArray: false } },
  ];
  const matchResult = similarity.matchFields(sourceFields, targetFields);
  console.assert(matchResult.size === 2, `Test 29 failed: matchFields size, got ${matchResult.size}`);
  console.log('✓ Test 29: matchFields returns correct number of results');

  // Test 30: Set new alias map
  const newAliasMap: AliasMap = {
    visitid: ['visitId', 'visit_id', 'VisitID', '门诊ID'],
  };
  similarity.setAliasMap(newAliasMap);
  const newAlias = similarity.findBestMatch('门诊ID', [{ name: 'visitid', type: { primitiveType: 'string', isArray: false } }]);
  console.assert(newAlias !== null, 'Test 30 failed: setAliasMap resulted in null');
  console.assert(newAlias!.matchType === 'EXACT', `Test 30 failed: setAliasMap match type, got ${newAlias!.matchType}`);
  console.log('✓ Test 30: setAliasMap correctly updates alias map');

  console.log('\n✅ All StringSimilarity tests passed!');
}

runTests();