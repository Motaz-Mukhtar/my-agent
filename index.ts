import { stepCountIs, streamText, generateText } from "ai";
// Import the google module from the ai-sdk package
import { google } from "@ai-sdk/google";
import { SYSTEM_PROMPT, COMMIT_MESSAGE_PROMPT } from "./prompts";
import { getFileChangesInDirectoryTool } from "./tools";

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
          getFileChangesInDirectoryTool: getFileChangesInDirectoryTool,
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
  // Get the file changes using the existing tool
  const changes = await getFileChangesInDirectoryTool.execute({ rootDir: directoryPath });
  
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

// Check command line arguments to determine which function to run
const args = process.argv.slice(2);
const command = args[0];

if (command === "commit") {
  const directory = args[1] || ".";
  await generateCommitMessage(directory);
} else if (command === "review") {
  const directory = args[1] || "../my-agent";
  await codeReviewAgent(
    `Review the code changes in '${directory}' directory, make your reviews and suggestions file by file`,
  );
} else {
  console.log("Usage:");
  console.log("  bun run index.ts commit [directory]  - Generate commit message for changes");
  console.log("  bun run index.ts review [directory]  - Review code changes");
  console.log("");
  console.log("Examples:");
  console.log("  bun run index.ts commit .");
  console.log("  bun run index.ts review ../my-project");
}