import { z } from "zod";
import { tool } from "ai";
import { simpleGit } from "simple-git";
import { writeFileSync, existsSync, mkdirSync } from "fs";
import { dirname, resolve } from "path";

// ============================================================================
// SCHEMAS
// ============================================================================

const fileChangeSchema = z.object({
  rootDir: z.string().min(1).describe("The root directory to analyze for changes"),
});

const markdownGenerationSchema = z.object({
  content: z.string().min(1).describe("The content to convert to markdown format"),
  filePath: z.string().min(1).describe("The file path where the markdown file should be saved"),
  title: z.string().optional().describe("Optional title for the markdown document"),
});

// ============================================================================
// TYPES
// ============================================================================

type FileChange = z.infer<typeof fileChangeSchema>;
type MarkdownGeneration = z.infer<typeof markdownGenerationSchema>;

// ============================================================================
// CONFIGURATION
// ============================================================================

const excludeFiles = ["dist", "bun.lock", "node_modules"];

// ============================================================================
// TOOL FUNCTIONS
// ============================================================================

/**
 * Analyzes git changes in a directory and returns file diffs
 * 
 * This function uses simple-git to get a summary of changes and then
 * retrieves the actual diff content for each changed file. It excludes
 * certain files like dist, bun.lock, and node_modules to focus on
 * relevant source code changes.
 * 
 * @param rootDir - The root directory to analyze for git changes
 * @returns Array of objects containing file names and their diff content
 */
async function getFileChangesInDirectory({ rootDir }: FileChange) {
  const git = simpleGit(rootDir);
  const summary = await git.diffSummary();
  const diffs: { file: string; diff: string }[] = [];

  for (const file of summary.files) {
    if (excludeFiles.some(excluded => file.file.includes(excluded))) continue;
    const diff = await git.diff(["--", file.file]);
    diffs.push({ file: file.file, diff });
  }

  return diffs;
}

/**
 * Generates a markdown file from provided content
 * 
 * This function takes content and converts it to a well-formatted markdown
 * document. It can optionally include a title and handles file creation
 * with proper directory structure. The generated markdown follows standard
 * formatting conventions.
 * 
 * @param content - The main content to include in the markdown file
 * @param filePath - The destination path for the markdown file
 * @param title - Optional title to add at the top of the document
 * @returns Success message with the file path
 */
async function generateMarkdownFile({ content, filePath, title }: MarkdownGeneration) {
  try {
    // Resolve the absolute path
    const absolutePath = resolve(filePath);
    
    // Ensure the directory exists
    const dir = dirname(absolutePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    // Build markdown content
    let markdownContent = "";
    
    if (title) {
      markdownContent += `# ${title}\n\n`;
    }
    
    // Add timestamp
    markdownContent += `*Generated on: ${new Date().toLocaleString()}*\n\n`;
    
    // Add main content
    markdownContent += content;
    
    // Ensure file has .md extension
    const finalPath = absolutePath.endsWith('.md') ? absolutePath : `${absolutePath}.md`;
    
    // Write the file
    writeFileSync(finalPath, markdownContent, 'utf8');
    
    return {
      success: true,
      message: `Markdown file successfully generated at: ${finalPath}`,
      filePath: finalPath
    };
    
  } catch (error: any) {
    return {
      success: false,
      message: `Error generating markdown file: ${error.message}`,
      filePath: null
    };
  }
}

// ============================================================================
// EXPORTED TOOLS
// ============================================================================

export const fileChangesTool = tool({
  description: "Get file changes in a directory using git diff",
  parameters: fileChangeSchema,
  execute: getFileChangesInDirectory,
});

export const generateMarkdownFileTool = tool({
  description: "Generate a markdown file from provided content",
  parameters: markdownGenerationSchema,
  execute: generateMarkdownFile,
});

// Export functions for direct use
export { getFileChangesInDirectory, generateMarkdownFile };