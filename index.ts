import { generateText, streamText, stepCountIs } from "ai";
import { google } from "@ai-sdk/google";
import { fileChangesTool, generateMarkdownFileTool, getFileChangesInDirectory } from "./tools.js";
import { COMMIT_MESSAGE_PROMPT, CODE_REVIEW_PROMPT, SYSTEM_PROMPT } from "./prompts.js";

const codeReviewAgent = async (prompt: string) => {
  // Retry logic for API calls
  const maxRetries = 3;
  let retryCount = 0;
  
  while (retryCount < maxRetries) {
    try {
      console.log(retryCount > 0 ? `\n⏳ Retrying... (${retryCount}/${maxRetries})` : "\n🤖 Reviewing code...");
      
      // Specify the model to use for generating text and a prompt
      const result = streamText({
        model: google("gemini-2.5-flash"),
        prompt,
        system: SYSTEM_PROMPT,
        tools: {
          getFileChanges: fileChangesTool,
          generateMarkdown: generateMarkdownFileTool,
        },
        stopWhen: stepCountIs(10),
      });

      for await (const chunk of result.textStream) {
        process.stdout.write(chunk);
      }
      return;
      
    } catch (error: any) {
      retryCount++;
      
      if (error.message?.includes("overloaded") || error.message?.includes("rate limit")) {
        if (retryCount < maxRetries) {
          const waitTime = Math.pow(2, retryCount) * 1000; // Exponential backoff: 2s, 4s, 8s
          console.log(`\n⚠️  API is overloaded. Waiting ${waitTime/1000}s before retry...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        } else {
          console.log("\n❌ Error: Google's Gemini API is currently overloaded.");
          console.log("💡 Please try again in a few minutes when the service is less busy.");
          return;
        }
      } else {
        console.log(`\n❌ Error during code review: ${error.message}`);
        return;
      }
    }
  }
};

const generateCommitMessage = async (directoryPath: string) => {
  // Get the file changes using the direct function
  const changes = await getFileChangesInDirectory({ rootDir: directoryPath });
  
  if (changes.length === 0) {
    console.log("No changes detected in the repository.");
    return;
  }

  // Format the changes for the AI prompt
  const changesText = changes.map(change => 
    `File: ${change.file}\n${change.diff}\n---\n`
  ).join('\n');

  const prompt = `Analyze the following code changes and generate an appropriate commit message:

${changesText}

Generate a commit message that accurately describes these changes.`;

  // Retry logic for API calls
  const maxRetries = 3;
  let retryCount = 0;
  
  while (retryCount < maxRetries) {
    try {
      console.log(retryCount > 0 ? `\n⏳ Retrying... (${retryCount}/${maxRetries})` : "\n🤖 Analyzing changes...");
      
      const result = await generateText({
        model: google("gemini-2.5-flash"),
        prompt,
        system: COMMIT_MESSAGE_PROMPT,
      });

      console.log("\n🚀 Generated Commit Message:");
      console.log("=" .repeat(50));
      console.log(result.text);
      console.log("=" .repeat(50));
      return;
      
    } catch (error: any) {
      retryCount++;
      
      if (error.message?.includes("overloaded") || error.message?.includes("rate limit")) {
        if (retryCount < maxRetries) {
          const waitTime = Math.pow(2, retryCount) * 1000; // Exponential backoff: 2s, 4s, 8s
          console.log(`\n⚠️  API is overloaded. Waiting ${waitTime/1000}s before retry...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        } else {
          console.log("\n❌ Error: Google's Gemini API is currently overloaded.");
          console.log("💡 Please try again in a few minutes when the service is less busy.");
          return;
        }
      } else {
        console.log(`\n❌ Error generating commit message: ${error.message}`);
        return;
      }
    }
  }
};

const generateMarkdownReport = async (directoryPath: string, outputPath: string) => {
  // Get the file changes using the direct function
  const changes = await getFileChangesInDirectory({ rootDir: directoryPath });
  
  if (changes.length === 0) {
    console.log("No changes detected in the repository.");
    return;
  }

  // Format the changes for markdown content
  let markdownContent = "## Code Changes Summary\n\n";
  
  changes.forEach((change, index) => {
    markdownContent += `### ${index + 1}. ${change.file}\n\n`;
    markdownContent += "```diff\n";
    markdownContent += change.diff;
    markdownContent += "\n```\n\n";
  });

  // Add statistics
  markdownContent += "## Statistics\n\n";
  markdownContent += `- **Total files changed:** ${changes.length}\n`;
  markdownContent += `- **Analysis date:** ${new Date().toLocaleString()}\n`;

  try {
    console.log("\n📝 Generating markdown report...");
    
    // Import the generateMarkdownFile function directly
    const { generateMarkdownFile } = await import('./tools.js');
    
    const result = await generateMarkdownFile({
      content: markdownContent,
      filePath: outputPath,
      title: "Code Changes Report"
    });

    if (result.success) {
      console.log("\n✅ Markdown report generated successfully!");
      console.log(`📄 File saved at: ${result.filePath}`);
    } else {
      console.log(`\n❌ Error: ${result.message}`);
    }
    
  } catch (error: any) {
    console.log(`\n❌ Error generating markdown report: ${error.message}`);
  }
};

// Check command line arguments to determine which function to run
const args = process.argv.slice(2);
const command = args[0];

if (command === "commit") {
  const directory = args[1] || ".";
  await generateCommitMessage(directory);
} else if (command === "review") {
  const directory = args[1] || ".";
  await codeReviewAgent(
    `Review the code changes in '${directory}' directory, make your reviews and suggestions file by file`,
  );
} else if (command === "markdown") {
  const directory = args[1] || ".";
  const outputPath = args[2] || "./code-changes-report.md";
  await generateMarkdownReport(directory, outputPath);
} else {
  console.log("Usage:");
  console.log("  bun run index.ts commit [directory]           - Generate commit message for changes");
  console.log("  bun run index.ts review [directory]           - Review code changes");
  console.log("  bun run index.ts markdown [directory] [output] - Generate markdown report of changes");
  console.log("");
  console.log("Examples:");
  console.log("  bun run index.ts commit .");
  console.log("  bun run index.ts review ../my-project");
  console.log("  bun run index.ts markdown . ./report.md");
}