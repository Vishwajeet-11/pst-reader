# PST Reader

A TypeScript command-line tool for exporting tasks from Microsoft Outlook PST files to JSON format. This tool extracts task data from PST files and saves them as individual JSON files organized by category.

## Installation

```bash
npm install
```

## Usage

### Basic Usage

Export all tasks from a PST file:
```bash
pst-reader tasks path/to/file.pst
```

### Running in Development

```bash
npx ts-node src/bin/pst-reader.cli.ts tasks path/to/file.pst --verbose
```

### Building for Production

```bash
npm run build
```

### Options

- `-p, --prefix <prefix>` - Only export tasks with titles starting with this prefix
- `--skip-empty` - Skip tasks with empty titles
- `--dry-run` - Dry run - don't actually export, just show what would be exported
- `--max-tasks <number>` - Maximum number of tasks to process (useful for testing)
- `-v, --verbose` - Enable verbose logging

### Examples

#### Export with filtering and preview
```bash
pst-reader tasks outlook.pst --prefix "Project:" --dry-run --verbose
```

#### Export limited tasks, skip empty titles
```bash
pst-reader tasks outlook.pst --max-tasks 50 --skip-empty --verbose
```

#### Export all tasks from a specific category
```bash
pst-reader tasks outlook.pst --prefix "Lead:" --verbose
```

## Output Structure

Tasks are exported to the following directory structure:
```
data/
└── [PST_FILENAME_WITHOUT_EXTENSION]/
    ├── [CATEGORY_1]/
    │   ├── Task_1_Title.json
    │   ├── Task_2_Title.json
    │   └── Task_2_Title_2.json      # Automatic suffix for duplicates
    ├── [CATEGORY_2]/
    │   └── Task_1_Title.json
    └── Uncategorized/               # Tasks without categories
        └── Task_1_Title.json
```

### JSON Format

Each task is saved as a JSON file containing:
```json
{
  "title": "Task Title",
  "category": "Project Tasks",
  "dueDate": "2023-12-31",
  "completed": true,
  "dateCompleted": "2023-12-30",
  "sourceFolderPath": "Top of Outlook data file > Tasks > Project Tasks",
  "originalTaskStatus": 2,
  "percentComplete": 100
}
```

## Project Structure

```
src/
├── pst-reader.cli.ts               # CLI entry point with Commander.js
├── services/
│   └── pst-task-export.service.ts  # Main PST processing and export service
├── models/
│   └── pst-task.dto.ts             # Task data transfer object
├── interfaces/
│   └── PstTaskExportOptions.ts     # TypeScript interfaces
└── utils/
    └── pst.utils.ts                # PST utility functions
```

## Dependencies

- **Commander.js**: CLI argument parsing and command structure (v11.1.0)
- **pst-extractor**: Microsoft Outlook PST file parsing (v1.11.0)
- **TypeScript**: Type safety and modern JavaScript features (v5.2.2)
- **ts-node**: Direct TypeScript execution without compilation
