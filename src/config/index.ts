/**
 * Config module index
 * Exports all configuration-related functionality
 */

// Re-export ConfigManager class and types from types module
export {
  ConfigManager,
  DEFAULT_CONFIG,
  type FullConfig,
  type RuleConfig,
  type AliasMap,
  type CLIArgs,
} from '../types/Config.js';

// Re-export factory function
export { createConfigManager } from './ConfigManager.js';