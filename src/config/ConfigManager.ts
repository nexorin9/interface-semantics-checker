/**
 * Configuration Manager
 * Loads and merges configuration from CLI args, .env, and defaults
 */

import {
  ConfigManager as ConfigManagerClass,
  type FullConfig,
  type RuleConfig,
  type AliasMap,
  type CLIArgs,
} from '../types/Config.js';

// Re-export types for convenience
export type { FullConfig, RuleConfig, AliasMap, CLIArgs };

// Export the ConfigManager class
export { ConfigManagerClass };

/**
 * Factory function to create a configured ConfigManager instance
 */
export function createConfigManager(cliArgs?: Partial<CLIArgs>): ConfigManagerClass {
  const manager = new ConfigManagerClass();
  manager.loadConfig(cliArgs);
  return manager;
}