# My AI Agent

An intelligent AI-powered tool for code review and commit message generation using Google's Gemini AI model.

## Features

- **Code Review**: Analyzes code changes and provides detailed, constructive feedback
- **Commit Message Generation**: Automatically generates conventional commit messages based on code changes
- **Git Integration**: Uses git diff to analyze changes in your repository

## Installation

Make sure you have [Bun](https://bun.sh) installed, then install dependencies:

```bash
bun install
```

## Usage

### Generate Commit Messages

Analyze your current changes and generate a commit message:

```bash
bun run index.ts commit .
```

Or specify a different directory:

```bash
bun run index.ts commit /path/to/your/repo
```

### Code Review

Get AI-powered code review for your changes:

```bash
bun run index.ts review .
```

Or review changes in a different directory:

```bash
bun run index.ts review /path/to/your/repo
```

### Help

Display usage information:

```bash
bun run index.ts
```

## How It Works

1. **Git Analysis**: The tool uses `simple-git` to analyze file changes in your repository
2. **AI Processing**: Changes are sent to Google's Gemini AI model for analysis
3. **Smart Output**: 
   - For commit messages: Generates conventional commit format messages
   - For code review: Provides detailed feedback on code quality, security, and best practices

## Configuration

The tool uses Google's Gemini AI model. Make sure you have the necessary API credentials configured in your environment.

## Dependencies

- `@ai-sdk/google`: Google AI SDK integration
- `ai`: AI SDK core functionality  
- `simple-git`: Git operations
- `zod`: Schema validation

## Examples

### Commit Message Output
```
🚀 Generated Commit Message:
==================================================
feat: Add user authentication system

Implement JWT-based authentication with login/logout endpoints.
Add password hashing and user session management.
==================================================
```

### Code Review Output
The tool provides detailed feedback on:
- Code correctness and potential bugs
- Code clarity and maintainability
- Performance considerations
- Security vulnerabilities
- Testing coverage
- Best practices adherence
