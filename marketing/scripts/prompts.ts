import * as fs from "fs";
import * as path from "path";
import { type PersonaConfig } from "./config.js";

export interface PromptItem {
  text: string;
  section: string;
  index: number;
  sourceFile: string;
}

interface DailyState {
  lastFile: string;
  lastIndex: number;
  updatedAt: string;
}

/**
 * Parse numbered prompts from a markdown file.
 * Handles both simple numbered lists and blockquote (> ...) prompts.
 */
export function parsePromptsFromMarkdown(filePath: string): PromptItem[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const prompts: PromptItem[] = [];
  const lines = content.split("\n");
  let currentSection = "General";
  let promptIndex = 0;

  for (const line of lines) {
    // Track section headers
    const sectionMatch = line.match(/^##\s+(.+)/);
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      continue;
    }

    // Match numbered prompts: "1. A close-up of..."
    const numberedMatch = line.match(/^\d+\.\s+(.+)/);
    if (numberedMatch) {
      promptIndex++;
      prompts.push({
        text: numberedMatch[1].trim(),
        section: currentSection,
        index: promptIndex,
        sourceFile: path.basename(filePath),
      });
      continue;
    }

    // Match blockquote prompts: "> A stunning overhead..."
    const blockquoteMatch = line.match(/^>\s+(.+)/);
    if (blockquoteMatch) {
      promptIndex++;
      prompts.push({
        text: blockquoteMatch[1].trim(),
        section: currentSection,
        index: promptIndex,
        sourceFile: path.basename(filePath),
      });
    }
  }

  return prompts;
}

/**
 * Discover all .md prompt files for a persona.
 */
export function discoverPromptFiles(persona: PersonaConfig): string[] {
  const dir = persona.promptsDir;
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => path.join(dir, f))
    .sort();
}

/**
 * Select the next N prompts using round-robin rotation.
 * Tracks state in .daily-state.json in the persona's content dir.
 */
export function selectDailyPrompts(
  persona: PersonaConfig,
  count: number
): PromptItem[] {
  const stateFile = path.join(persona.contentDir, ".daily-state.json");
  let state: DailyState = { lastFile: "", lastIndex: 0, updatedAt: "" };

  if (fs.existsSync(stateFile)) {
    state = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
  }

  // Collect all prompts from daily prompt files in order
  const allPrompts: PromptItem[] = [];
  for (const file of persona.dailyPromptFiles) {
    const fullPath = path.join(persona.promptsDir, file);
    if (fs.existsSync(fullPath)) {
      allPrompts.push(...parsePromptsFromMarkdown(fullPath));
    }
  }

  if (allPrompts.length === 0) {
    console.warn(`No prompts found for ${persona.name}`);
    return [];
  }

  // Find where we left off
  let startIdx = 0;
  if (state.lastFile && state.lastIndex > 0) {
    const lastPromptIdx = allPrompts.findIndex(
      (p) => p.sourceFile === state.lastFile && p.index === state.lastIndex
    );
    if (lastPromptIdx >= 0) {
      startIdx = lastPromptIdx + 1;
    }
  }

  // Wrap around if we've gone through all prompts
  if (startIdx >= allPrompts.length) {
    startIdx = 0;
  }

  // Pick the next N prompts (wrapping around if needed)
  const selected: PromptItem[] = [];
  for (let i = 0; i < count; i++) {
    const idx = (startIdx + i) % allPrompts.length;
    selected.push(allPrompts[idx]);
  }

  return selected;
}

/**
 * Save the daily rotation state after generating.
 */
export function saveDailyState(
  persona: PersonaConfig,
  lastPrompt: PromptItem
): void {
  const stateFile = path.join(persona.contentDir, ".daily-state.json");
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  const state: DailyState = {
    lastFile: lastPrompt.sourceFile,
    lastIndex: lastPrompt.index,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}
