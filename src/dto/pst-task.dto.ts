/**
 * DTO representing a task extracted from a PST file
 */
export class PstTaskDto {
  /**
   * Task title from PST subject
   */
  title: string;

  /**
   * Category from PST folder structure or categories
   */
  category?: string;

  /**
   * Due date from PST task due date
   */
  dueDate?: string;

  /**
   * Completion status based on PST task status
   */
  completed: boolean;

  /**
   * Completion date from PST task completed date
   */
  dateCompleted?: string;

  /**
   * Original PST folder path for reference
   */
  sourceFolderPath?: string;

  /**
   * PST task status value for debugging
   */
  originalTaskStatus?: number;

  /**
   * PST task percent complete value
   */
  percentComplete?: number;

  constructor(data: Partial<PstTaskDto>) {
    this.title = data.title || '';
    this.category = data.category;
    this.dueDate = data.dueDate;
    this.completed = data.completed || false;
    this.dateCompleted = data.dateCompleted;
    this.sourceFolderPath = data.sourceFolderPath;
    this.originalTaskStatus = data.originalTaskStatus;
    this.percentComplete = data.percentComplete;
  }
}
