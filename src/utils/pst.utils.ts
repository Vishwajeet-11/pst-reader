import { PSTFile, PSTFolder, PSTTask } from 'pst-extractor';

/**
 * Utility functions for PST file processing
 */
export class PstUtils {
  /**
   * Maps PST task status to completion flag
   * Based on Microsoft Outlook task status values:
   * 0 = Not Started
   * 1 = In Progress  
   * 2 = Completed
   * 3 = Waiting on someone else
   * 4 = Deferred
   */
  static mapTaskStatusToCompleted(taskStatus: number): boolean {
    return taskStatus === 2; // Only "Completed" status maps to true
  }

  /**
   * Formats a date from PST to ISO string format
   */
  static formatDateToISOString(date: Date | null): string | undefined {
    if (!date) return undefined;
    
    try {
      // Convert to YYYY-MM-DD format
      return date.toISOString().split('T')[0];
    } catch (error) {
      console.warn('Failed to format date:', date, error);
      return undefined;
    }
  }

  /**
   * Builds a folder path string from folder hierarchy
   */
  static buildFolderPath(folderNames: string[]): string {
    return folderNames.filter(name => name && name.trim()).join(' > ');
  }

  /**
   * Extracts category from folder structure
   * Uses the deepest non-root folder name as category
   */
  static extractCategoryFromFolderPath(folderNames: string[]): string | undefined {
    // Filter out empty names and common root folders
    const filteredNames = folderNames.filter(name => 
      name && 
      name.trim() && 
      !['Root', 'Mailbox', 'IPM_SUBTREE', 'Tasks', 'Top of Outlook data file', 'Top of Personal Folders'].includes(name.trim())
    );
    
    // Return the last meaningful folder name as category
    return filteredNames.length > 0 ? filteredNames[filteredNames.length - 1] : undefined;
  }

  /**
   * Validates and sanitizes task title
   */
  static sanitizeTaskTitle(subject: string): string {
    if (!subject || !subject.trim()) {
      return 'Untitled Task';
    }
    
    return subject.trim().substring(0, 500); // Ensure max length
  }

  /**
   * Checks if a task should be exported based on filters
   */
  static shouldExportTask(task: PSTTask, filterOptions?: {
    skipEmptyTitles?: boolean;
    titlePrefix?: string;
  }): boolean {
    if (!task || !task.subject) {
      return !filterOptions?.skipEmptyTitles;
    }

    const title = task.subject.trim();
    
    // Skip empty titles if requested
    if (filterOptions?.skipEmptyTitles && !title) {
      return false;
    }

    // Filter by title prefix if specified
    if (filterOptions?.titlePrefix && !title.startsWith(filterOptions.titlePrefix)) {
      return false;
    }

    return true;
  }

  /**
   * Gets the reason why a task was skipped
   */
  static getSkipReason(task: PSTTask, filterOptions?: {
    skipEmptyTitles?: boolean;
    titlePrefix?: string;
  }): string {
    if (!task) {
      return "Task object is null/undefined";
    }

    if (!task.subject) {
      if (filterOptions?.skipEmptyTitles) {
        return "Task has no subject and skipEmptyTitles is enabled";
      }
      return "Task has no subject but was exported anyway";
    }

    const title = task.subject.trim();
    
    // Check if skipped due to empty title
    if (filterOptions?.skipEmptyTitles && !title) {
      return "Task has empty title and skipEmptyTitles is enabled";
    }

    // Check if skipped due to title prefix filter
    if (filterOptions?.titlePrefix && !title.startsWith(filterOptions.titlePrefix)) {
      return `Title "${title}" doesn't start with required prefix "${filterOptions.titlePrefix}"`;
    }

    return "Unknown reason (this shouldn't happen)";
  }

  /**
   * Logs export statistics
   */
  static logExportStats(stats: {
    foldersProcessed: number;
    tasksProcessed: number;
    tasksExported: number;
    tasksSkipped: number;
    errors: number;
  }): void {
    console.log('\n=== PST Export Statistics ===');
    console.log(`Folders processed: ${stats.foldersProcessed}`);
    console.log(`Tasks processed: ${stats.tasksProcessed}`);
    console.log(`Tasks exported: ${stats.tasksExported}`);
    console.log(`Tasks skipped: ${stats.tasksSkipped}`);
    console.log(`Errors: ${stats.errors}`);
    console.log('=============================\n');
  }
}
