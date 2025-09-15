# Code Changes Report

*Generated on: 9/15/2025, 5:42:48 PM*

## Code Changes Summary

### 1. index.ts

```diff
diff --git a/index.ts b/index.ts
index 269639a..05350ae 100644
--- a/index.ts
+++ b/index.ts
@@ -1,8 +1,7 @@
-import { stepCountIs, streamText, generateText } from "ai";
-// Import the google module from the ai-sdk package
+import { generateText, streamText } from "ai";
 import { google } from "@ai-sdk/google";
-import { SYSTEM_PROMPT, COMMIT_MESSAGE_PROMPT } from "./prompts";
-import { getFileChangesInDirectoryTool } from "./tools";
+import { fileChangesTool, generateMarkdownFileTool, getFileChangesInDirectory } from "./tools.js";
+import { COMMIT_MESSAGE_PROMPT, CODE_REVIEW_PROMPT } from "./prompts.js";
 
 const codeReviewAgent = async (prompt: string) => {
   // Retry logic for API calls
@@ -19,7 +18,8 @@ const codeReviewAgent = async (prompt: string) => {
         prompt,
         system: SYSTEM_PROMPT,
         tools: {
-          getFileChangesInDirectoryTool: getFileChangesInDirectoryTool,
+          getFileChanges: fileChangesTool,
+          generateMarkdown: generateMarkdownFileTool,
         },
         stopWhen: stepCountIs(10),
       });
@@ -52,8 +52,8 @@ const codeReviewAgent = async (prompt: string) => {
 };
 
 const generateCommitMessage = async (directoryPath: string) => {
-  // Get the file changes using the existing tool
-  const changes = await getFileChangesInDirectoryTool.execute({ rootDir: directoryPath });
+  // Get the file changes using the direct function
+  const changes = await getFileChangesInDirectory({ rootDir: directoryPath });
   
   if (changes.length === 0) {
     console.log("No changes detected in the repository.");
@@ -113,6 +113,54 @@ Generate a commit message that accurately describes these changes.`;
   }
 };
 
+const generateMarkdownReport = async (directoryPath: string, outputPath: string) => {
+  // Get the file changes using the direct function
+  const changes = await getFileChangesInDirectory({ rootDir: directoryPath });
+  
+  if (changes.length === 0) {
+    console.log("No changes detected in the repository.");
+    return;
+  }
+
+  // Format the changes for markdown content
+  let markdownContent = "## Code Changes Summary\n\n";
+  
+  changes.forEach((change, index) => {
+    markdownContent += `### ${index + 1}. ${change.file}\n\n`;
+    markdownContent += "```diff\n";
+    markdownContent += change.diff;
+    markdownContent += "\n```\n\n";
+  });
+
+  // Add statistics
+  markdownContent += "## Statistics\n\n";
+  markdownContent += `- **Total files changed:** ${changes.length}\n`;
+  markdownContent += `- **Analysis date:** ${new Date().toLocaleString()}\n`;
+
+  try {
+    console.log("\n📝 Generating markdown report...");
+    
+    // Import the generateMarkdownFile function directly
+    const { generateMarkdownFile } = await import('./tools.js');
+    
+    const result = await generateMarkdownFile({
+      content: markdownContent,
+      filePath: outputPath,
+      title: "Code Changes Report"
+    });
+
+    if (result.success) {
+      console.log("\n✅ Markdown report generated successfully!");
+      console.log(`📄 File saved at: ${result.filePath}`);
+    } else {
+      console.log(`\n❌ Error: ${result.message}`);
+    }
+    
+  } catch (error: any) {
+    console.log(`\n❌ Error generating markdown report: ${error.message}`);
+  }
+};
+
 // Check command line arguments to determine which function to run
 const args = process.argv.slice(2);
 const command = args[0];
@@ -121,16 +169,22 @@ if (command === "commit") {
   const directory = args[1] || ".";
   await generateCommitMessage(directory);
 } else if (command === "review") {
-  const directory = args[1] || "../my-agent";
+  const directory = args[1] || ".";
   await codeReviewAgent(
     `Review the code changes in '${directory}' directory, make your reviews and suggestions file by file`,
   );
+} else if (command === "markdown") {
+  const directory = args[1] || ".";
+  const outputPath = args[2] || "./code-changes-report.md";
+  await generateMarkdownReport(directory, outputPath);
 } else {
   console.log("Usage:");
-  console.log("  bun run index.ts commit [directory]  - Generate commit message for changes");
-  console.log("  bun run index.ts review [directory]  - Review code changes");
+  console.log("  bun run index.ts commit [directory]           - Generate commit message for changes");
+  console.log("  bun run index.ts review [directory]           - Review code changes");
+  console.log("  bun run index.ts markdown [directory] [output] - Generate markdown report of changes");
   console.log("");
   console.log("Examples:");
   console.log("  bun run index.ts commit .");
   console.log("  bun run index.ts review ../my-project");
+  console.log("  bun run index.ts markdown . ./report.md");
 }
\ No newline at end of file

```

### 2. tools.ts

```diff
diff --git a/tools.ts b/tools.ts
index 69dd5f1..7e40746 100644
--- a/tools.ts
+++ b/tools.ts
@@ -1,23 +1,58 @@
 import { z } from "zod";
 import { tool } from "ai";
 import { simpleGit } from "simple-git";
+import { writeFileSync, existsSync, mkdirSync } from "fs";
+import { dirname, resolve } from "path";
 
-const fileChange = z.object({
-  rootDir: z.string().min(1).describe("The root directory"),
+// ============================================================================
+// SCHEMAS
+// ============================================================================
+
+const fileChangeSchema = z.object({
+  rootDir: z.string().min(1).describe("The root directory to analyze for changes"),
+});
+
+const markdownGenerationSchema = z.object({
+  content: z.string().min(1).describe("The content to convert to markdown format"),
+  filePath: z.string().min(1).describe("The file path where the markdown file should be saved"),
+  title: z.string().optional().describe("Optional title for the markdown document"),
 });
 
-type FileChange = z.infer<typeof fileChange>;
+// ============================================================================
+// TYPES
+// ============================================================================
+
+type FileChange = z.infer<typeof fileChangeSchema>;
+type MarkdownGeneration = z.infer<typeof markdownGenerationSchema>;
 
+// ============================================================================
+// CONFIGURATION
+// ============================================================================
 
-const excludeFiles = ["dist", "bun.lock"];
+const excludeFiles = ["dist", "bun.lock", "node_modules"];
 
+// ============================================================================
+// TOOL FUNCTIONS
+// ============================================================================
+
+/**
+ * Analyzes git changes in a directory and returns file diffs
+ * 
+ * This function uses simple-git to get a summary of changes and then
+ * retrieves the actual diff content for each changed file. It excludes
+ * certain files like dist, bun.lock, and node_modules to focus on
+ * relevant source code changes.
+ * 
+ * @param rootDir - The root directory to analyze for git changes
+ * @returns Array of objects containing file names and their diff content
+ */
 async function getFileChangesInDirectory({ rootDir }: FileChange) {
   const git = simpleGit(rootDir);
   const summary = await git.diffSummary();
   const diffs: { file: string; diff: string }[] = [];
 
   for (const file of summary.files) {
-    if (excludeFiles.includes(file.file)) continue;
+    if (excludeFiles.some(excluded => file.file.includes(excluded))) continue;
     const diff = await git.diff(["--", file.file]);
     diffs.push({ file: file.file, diff });
   }
@@ -25,8 +60,79 @@ async function getFileChangesInDirectory({ rootDir }: FileChange) {
   return diffs;
 }
 
-export const getFileChangesInDirectoryTool = tool({
-  description: "Gets the code changes made in given directory",
-  inputSchema: fileChange,
+/**
+ * Generates a markdown file from provided content
+ * 
+ * This function takes content and converts it to a well-formatted markdown
+ * document. It can optionally include a title and handles file creation
+ * with proper directory structure. The generated markdown follows standard
+ * formatting conventions.
+ * 
+ * @param content - The main content to include in the markdown file
+ * @param filePath - The destination path for the markdown file
+ * @param title - Optional title to add at the top of the document
+ * @returns Success message with the file path
+ */
+async function generateMarkdownFile({ content, filePath, title }: MarkdownGeneration) {
+  try {
+    // Resolve the absolute path
+    const absolutePath = resolve(filePath);
+    
+    // Ensure the directory exists
+    const dir = dirname(absolutePath);
+    if (!existsSync(dir)) {
+      mkdirSync(dir, { recursive: true });
+    }
+
+    // Build markdown content
+    let markdownContent = "";
+    
+    if (title) {
+      markdownContent += `# ${title}\n\n`;
+    }
+    
+    // Add timestamp
+    markdownContent += `*Generated on: ${new Date().toLocaleString()}*\n\n`;
+    
+    // Add main content
+    markdownContent += content;
+    
+    // Ensure file has .md extension
+    const finalPath = absolutePath.endsWith('.md') ? absolutePath : `${absolutePath}.md`;
+    
+    // Write the file
+    writeFileSync(finalPath, markdownContent, 'utf8');
+    
+    return {
+      success: true,
+      message: `Markdown file successfully generated at: ${finalPath}`,
+      filePath: finalPath
+    };
+    
+  } catch (error: any) {
+    return {
+      success: false,
+      message: `Error generating markdown file: ${error.message}`,
+      filePath: null
+    };
+  }
+}
+
+// ============================================================================
+// EXPORTED TOOLS
+// ============================================================================
+
+export const fileChangesTool = tool({
+  description: "Get file changes in a directory using git diff",
+  parameters: fileChangeSchema,
   execute: getFileChangesInDirectory,
-});
\ No newline at end of file
+});
+
+export const generateMarkdownFileTool = tool({
+  description: "Generate a markdown file from provided content",
+  parameters: markdownGenerationSchema,
+  execute: generateMarkdownFile,
+});
+
+// Export functions for direct use
+export { getFileChangesInDirectory, generateMarkdownFile };
\ No newline at end of file

```

## Statistics

- **Total files changed:** 2
- **Analysis date:** 9/15/2025, 5:42:48 PM
