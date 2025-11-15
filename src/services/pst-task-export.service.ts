import { PSTFile, PSTFolder, PSTTask } from 'pst-extractor';
import * as fs from 'fs';
import * as path from 'path';
import { PstTaskDto } from '../dto/pst-task.dto';
import { PstUtils } from '../utils/pst.utils';

export interface PstTaskExportOptions {
  /**
   * Only export tasks with titles starting with this prefix
   */
  titlePrefix?: string;

  /**
   * Skip tasks with empty titles
   */
  skipEmptyTitles?: boolean;

  /**
   * Dry run - don't actually export, just show what would be exported
   */
  dryRun?: boolean;

  /**
   * Maximum number of tasks to process (for testing)
   */
  maxTasks?: number;

  /**
   * Enable verbose logging
   */
  verbose?: boolean;
}

export interface PstTaskExportResult {
  success: boolean;
  totalTasksProcessed: number;
  totalTasksExported: number;
  totalTasksSkipped: number;
  totalErrors: number;
  foldersProcessed: number;
  errors: string[];
}

export class PstTaskExportService {
  private verbose: boolean = false;
  private currentPstFilePath: string = '';

  /**
   * Exports tasks from a PST file based on the provided options
   * @param pstFilePath - Path to the PST file
   * @param options - Configuration options for exporting tasks
   * @returns Promise that resolves to the result of the operation
   */
  async exportTasksFromPst(
    pstFilePath: string,
    options: PstTaskExportOptions
  ): Promise<PstTaskExportResult> {
    this.verbose = options.verbose || false;
    
    const result: PstTaskExportResult = {
      success: false,
      totalTasksProcessed: 0,
      totalTasksExported: 0,
      totalTasksSkipped: 0,
      totalErrors: 0,
      foldersProcessed: 0,
      errors: []
    };

    try {
      this.log('📖 Exporting tasks from PST file…');

      // Log options
      this.logOptions(options);

      // Validate PST file exists
      if (!fs.existsSync(pstFilePath)) {
        throw new Error(`PST file not found: ${pstFilePath}`);
      }

      this.log(`📥 Starting PST processing with file: ${pstFilePath}`);
      this.currentPstFilePath = pstFilePath;
      
      // Clean up existing output folder for this PST file
      if (!options.dryRun) {
        await this.cleanupOutputFolder();
      }
      
      if (options.dryRun) {
        this.log('🔍 DRY RUN MODE - No tasks will be actually exported');
      }

      const startTime = Date.now();

      // Load PST file
      const pstFile = new PSTFile(pstFilePath);
      this.log(`📂 PST file loaded: ${pstFile.getMessageStore().displayName}`);

      // Process the root folder recursively
      const rootFolder = pstFile.getRootFolder();
      const folderPath: string[] = [];
      
      await this.processFolderRecursively(
        rootFolder, 
        folderPath, 
        result, 
        options
      );

      pstFile.close();

      const duration = Date.now() - startTime;
      this.log(`✅ PST export completed in ${duration}ms`);

      // Log statistics
      PstUtils.logExportStats({
        foldersProcessed: result.foldersProcessed,
        tasksProcessed: result.totalTasksProcessed,
        tasksExported: result.totalTasksExported,
        tasksSkipped: result.totalTasksSkipped,
        errors: result.totalErrors
      });

      result.success = result.totalErrors === 0 || result.totalTasksExported > 0;
    } catch (error: any) {
      const errorMessage = `Failed to export PST file: ${error.message}`;
      console.error(`❌ ${errorMessage}`);
      if (this.verbose) {
        console.error(error.stack);
      }
      result.errors.push(errorMessage);
      result.totalErrors++;
    }

    return result;
  }

  /**
   * Logs the current configuration options
   * @param options - The options to log
   */
  private logOptions(options: PstTaskExportOptions): void {
    if (!options.verbose) {
      return;
    }
    this.log('📋 Configuration:');
    this.log(`  • Title prefix filter: "${options.titlePrefix || 'None'}"`);
    this.log(`  • Skipping empty titles: ${options.skipEmptyTitles ? 'YES' : 'NO'}`);
    this.log(`  • Dry run mode: ${options.dryRun ? 'YES' : 'NO'}`);
    this.log(`  • Max tasks limit: ${options.maxTasks || 'No limit'}`);
    this.log('');
  }

  private log(message: string): void {
    console.log(message);
  }

  private debug(message: string): void {
    if (this.verbose) {
      this.log(`[DEBUG] ${message}`);
    }
  }

  private error(message: string): void {
    console.error(`❌ ${message}`);
  }

  /**
   * Recursively processes folders to find tasks
   */
  private async processFolderRecursively(
    folder: PSTFolder,
    currentPath: string[],
    result: PstTaskExportResult,
    options: PstTaskExportOptions
  ): Promise<void> {
    try {
      result.foldersProcessed++;
      
      // Add current folder to path (skip root folder which has no display name)
      const folderName = folder.displayName;
      if (folderName) {
        currentPath = [...currentPath, folderName];
        this.debug(`Processing folder: ${PstUtils.buildFolderPath(currentPath)}`);
      }

      // Process tasks in current folder
      await this.processTasksInFolder(folder, currentPath, result, options);

      // Process subfolders
      if (folder.hasSubfolders) {
        const childFolders = folder.getSubFolders();
        for (const childFolder of childFolders) {
          // Check limit before processing subfolder (silent check)
          if (options.maxTasks && result.totalTasksProcessed >= options.maxTasks) {
            return;
          }
          
          await this.processFolderRecursively(childFolder, currentPath, result, options);
        }
      }

    } catch (error: any) {
      const errorMessage = `Error processing folder ${PstUtils.buildFolderPath(currentPath)}: ${error.message}`;
      this.error(errorMessage);
      result.errors.push(errorMessage);
      result.totalErrors++;
    }
  }

  /**
   * Processes all tasks in a given folder
   */
  private async processTasksInFolder(
    folder: PSTFolder,
    folderPath: string[],
    result: PstTaskExportResult,
    options: PstTaskExportOptions
  ): Promise<void> {
    if (folder.contentCount === 0) {
      return;
    }

    try {
      let task: PSTTask | null = folder.getNextChild();
      
      while (task != null) {
        try {
          // Only process if it's actually a task
          if (task.messageClass === 'IPM.Task') {
            result.totalTasksProcessed++;

            if (PstUtils.shouldExportTask(task, options)) {
              await this.processSingleTask(task, folderPath, result, options);
            } else {
              result.totalTasksSkipped++;
              const skipReason = PstUtils.getSkipReason(task, options);
              this.log(`⏭️ SKIPPED task: "${task.subject || 'Untitled'}" - Reason: ${skipReason}`);
              this.debug(`  Folder: ${PstUtils.buildFolderPath(folderPath)}`);
              this.debug(`  Message class: ${task.messageClass}`);
              this.debug(`  Subject: "${task.subject}"`);
              this.debug(`  Task status: ${task.taskStatus}`);
            }
          }

          // Respect max tasks limit
          if (options.maxTasks && result.totalTasksProcessed >= options.maxTasks) {
            this.log(`🛑 Reached maximum task limit (${options.maxTasks}), stopping export`);
            break;
          }

          task = folder.getNextChild();

        } catch (error: any) {
          const errorMessage = `Error processing individual task: ${error.message}`;
          this.error(errorMessage);
          result.errors.push(errorMessage);
          result.totalErrors++;
          
          // Continue with next task
          try {
            task = folder.getNextChild();
          } catch (nextError: any) {
            this.error(`Error getting next task: ${nextError.message}`);
            break;
          }
        }
      }

    } catch (error: any) {
      const errorMessage = `Error processing tasks in folder ${PstUtils.buildFolderPath(folderPath)}: ${error.message}`;
      this.error(errorMessage);
      result.errors.push(errorMessage);
      result.totalErrors++;
    }
  }

  /**
   * Processes a single task and exports it
   */
  private async processSingleTask(
    pstTask: PSTTask,
    folderPath: string[],
    result: PstTaskExportResult,
    options: PstTaskExportOptions
  ): Promise<void> {
    try {
      // Extract task data
      const pstTaskDto = this.extractTaskData(pstTask, folderPath);

      this.debug(`Exporting task: ${pstTaskDto.title}`);

      if (!options.dryRun) {
        // Save the task
        await this.saveTask(pstTaskDto);
      }

      result.totalTasksExported++;
      this.log(`${options.dryRun ? '🔍 [DRY RUN] ' : '📝 '}Exported task: ${pstTaskDto.title}`);

    } catch (error: any) {
      const errorMessage = `Error exporting task "${pstTask.subject}": ${error.message}`;
      this.error(errorMessage);
      result.errors.push(errorMessage);
      result.totalErrors++;
    }
  }

  /**
   * Extracts task data from PST task object
   */
  private extractTaskData(pstTask: PSTTask, folderPath: string[]): PstTaskDto {
    const title = PstUtils.sanitizeTaskTitle(pstTask.subject);
    const category = PstUtils.extractCategoryFromFolderPath(folderPath);
    const dueDate = PstUtils.formatDateToISOString(pstTask.taskDueDate);
    const completed = PstUtils.mapTaskStatusToCompleted(pstTask.taskStatus);
    const dateCompleted = completed ? PstUtils.formatDateToISOString(pstTask.taskDateCompleted) : undefined;

    // TODO:
    // Here the PST task body should be accessed and processed as needed.

    // Debug logging for category extraction
    if (this.verbose) {
      this.debug(`Task "${title}" - Folder path: [${folderPath.join(' > ')}] → Category: "${category || '(empty)'}"`);
    }

    return new PstTaskDto({
      title,
      category,
      dueDate,
      completed,
      dateCompleted,
      sourceFolderPath: PstUtils.buildFolderPath(folderPath),
      originalTaskStatus: pstTask.taskStatus,
      percentComplete: pstTask.percentComplete
    });
  }

  /**
   * Saves a single task to the file system
   * Format: /data/[PST_FILENAME_WITHOUT_EXTENSION]/[SANITIZED_TASK_CATEGORY]/[SANITIZED_TASK_TITLE].json
   */
  private async saveTask(pstTaskDto: PstTaskDto): Promise<void> {
    try {
      // Get PST filename without extension
      const pstBaseName = path.basename(this.currentPstFilePath, '.pst');
      
      // Sanitize category and title for filesystem
      const sanitizedCategory = this.sanitizeForFilename(pstTaskDto.category || 'Uncategorized');
      const sanitizedTitle = this.sanitizeForFilename(pstTaskDto.title);
      
      // Build directory path: /data/[PST_FILENAME]/[CATEGORY]/
      const baseDir = path.join(process.cwd(), 'data', pstBaseName, sanitizedCategory);
      
      // Create directory if it doesn't exist
      if (!fs.existsSync(baseDir)) {
        fs.mkdirSync(baseDir, { recursive: true });
        this.debug(`Created directory: ${baseDir}`);
      }
      
      // Build full file path with duplicate handling
      const filename = this.getUniqueFilename(baseDir, sanitizedTitle, '.json');
      const fullPath = path.join(baseDir, filename);
      
      // Serialize DTO to JSON
      const jsonContent = JSON.stringify(pstTaskDto, null, 2);
      
      // Write to file
      fs.writeFileSync(fullPath, jsonContent, 'utf8');
      
      this.debug(`Task saved to: ${fullPath}`);
      
    } catch (error: any) {
      throw new Error(`Failed to save task to file system: ${error.message}`);
    }
  }

  /**
   * Cleans up the output folder for the current PST file
   */
  private async cleanupOutputFolder(): Promise<void> {
    try {
      const pstBaseName = path.basename(this.currentPstFilePath, '.pst');
      const outputDir = path.join(process.cwd(), 'data', pstBaseName);
      
      if (fs.existsSync(outputDir)) {
        this.debug(`Cleaning up existing output folder: ${outputDir}`);
        fs.rmSync(outputDir, { recursive: true, force: true });
        this.debug(`Deleted folder: ${outputDir}`);
      }
    } catch (error: any) {
      this.error(`Failed to cleanup output folder: ${error.message}`);
      // Don't throw - continue processing even if cleanup fails
    }
  }

  /**
   * Gets a unique filename by adding suffixes if the file already exists
   */
  private getUniqueFilename(directory: string, baseName: string, extension: string): string {
    let filename = `${baseName}${extension}`;
    let fullPath = path.join(directory, filename);
    let counter = 1;
    
    // Check if file exists and add suffix if needed
    while (fs.existsSync(fullPath)) {
      filename = `${baseName}_${counter}${extension}`;
      fullPath = path.join(directory, filename);
      counter++;
      
      // Safety check to prevent infinite loop
      if (counter > 1000) {
        this.error(`Too many duplicate files for base name: ${baseName}`);
        filename = `${baseName}_${Date.now()}${extension}`;
        break;
      }
    }
    
    if (counter > 1) {
      this.debug(`File already exists, using unique filename: ${filename}`);
    }
    
    return filename;
  }

  /**
   * Sanitizes a string to be safe for use as a filename or directory name
   */
  private sanitizeForFilename(input: string): string {
    if (!input || input.trim().length === 0) {
      return 'Untitled';
    }
    
    return input
      .trim()
      // Replace invalid filename characters with underscore
      .replace(/[<>:"/\\|?*]/g, '_')
      // Replace multiple spaces with single underscore
      .replace(/\s+/g, '_')
      // Remove leading/trailing dots and spaces
      .replace(/^[.\s]+|[.\s]+$/g, '')
      // Limit length to prevent filesystem issues
      .substring(0, 200)
      // Ensure we don't end with a dot
      .replace(/\.+$/, '')
      // Fallback if empty after sanitization
      || 'Sanitized_Name';
  }
}
