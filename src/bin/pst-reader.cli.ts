#!/usr/bin/env ts-node

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { PstTaskExportService, PstTaskExportOptions, PstTaskExportResult } from '../services/pst-task-export.service';

const packageJson = require('../../package.json');

const program = new Command();

program
  .name('pst-reader')
  .description(packageJson.description)
  .version(packageJson.version);

program
  .command('tasks')
  .description('Export tasks from a PST file')
  .argument('<pstFilePath>', 'Path to the PST file to export')
  .option('-p, --prefix <prefix>', 'Only export tasks with titles starting with this prefix')
  .option('--skip-empty', 'Skip tasks with empty titles', false)
  .option('--dry-run', 'Show what would be processed without actually exporting', false)
  .option('--max-tasks <number>', 'Maximum number of tasks to export (for testing)', parseInt)
  .option('-v, --verbose', 'Enable verbose logging', false)
  .action(async (pstFilePath: string, options: any) => {
    try {
      // Validate PST file path
      const resolvedPath = path.resolve(pstFilePath);
      if (!fs.existsSync(resolvedPath)) {
        console.error(`❌ PST file not found: ${resolvedPath}`);
        process.exit(1);
      }

      if (!resolvedPath.toLowerCase().endsWith('.pst')) {
        console.warn('⚠️ File does not have .pst extension. Continuing anyway…');
      }

      // Log export configuration
      console.log('=== PST Export Configuration ===');
      console.log(`PST File: ${resolvedPath}`);
      if (options.prefix) {
        console.log(`Title prefix filter: "${options.prefix}"`);
      }
      if (options.skipEmpty) {
        console.log('Skipping tasks with empty titles: YES');
      }
      if (options.dryRun) {
        console.log('Dry run mode: YES (no data will be exported)');
      }
      if (options.maxTasks) {
        console.log(`Maximum tasks: ${options.maxTasks}`);
      }
      console.log('================================\n');

      // Create export service
      const exportService = new PstTaskExportService();

      // Prepare export options
      const exportOptions: PstTaskExportOptions = {
        titlePrefix: options.prefix,
        skipEmptyTitles: options.skipEmpty,
        dryRun: options.dryRun,
        maxTasks: options.maxTasks,
        verbose: options.verbose,
      };

      // Perform the export
      console.log('📥 Starting PST task export…\n');
      const result = await exportService.exportTasksFromPst(resolvedPath, exportOptions);

      // Display results
      displayExportResults(result);

      // Set exit code based on success
      process.exit(result.success ? 0 : 1);

    } catch (error: any) {
      console.error(`❌ Export failed: ${error.message}`);
      if (options.verbose) {
        console.error(error.stack);
      }
      process.exit(1);
    }
  });

/**
 * Displays export results in a user-friendly format
 */
function displayExportResults(result: PstTaskExportResult): void {
  // Show success/failure status with color
  if (result.success) {
    console.log('🎉 Export completed successfully!');
  } else {
    console.log('💥 Export failed!');
  }
  
  // Show errors if any occurred
  if (result.errors && result.errors.length > 0) {
    console.log('\n=== ERRORS ===');
    result.errors.forEach((error: string, index: number) => {
      console.log(`${index + 1}. ${error}`);
    });
    console.log('================\n');
  }
}

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('💥 Unhandled Rejection:', reason);
  process.exit(1);
});

// Parse command line arguments
program.parse(process.argv);
