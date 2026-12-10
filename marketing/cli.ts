#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import chalk from "chalk";
import * as fs from "fs";
import { PERSONAS } from "./scripts/config.js";
import { discoverPromptFiles, parsePromptsFromMarkdown, selectDailyPrompts, saveDailyState } from "./scripts/prompts.js";
import { generateDaily, generateDailyAll } from "./scripts/daily.js";
import { generateVideo, getModel } from "./scripts/sora.js";
import { generateImage } from "./scripts/dalle.js";
import { generateCopy, generateCopyFromImage } from "./scripts/copy.js";
import { getDateDir, getPersona, slugify } from "./scripts/config.js";
import * as path from "path";

const program = new Command();

program
  .name("nutra-vida-marketing")
  .description("Nutra Vida marketing content generation CLI")
  .version("1.0.0");

// ==================== DAILY ====================
program
  .command("daily")
  .description("Generate daily content packages for personas")
  .argument("[persona]", 'Persona name: diana, jake, brand, or "all"', "all")
  .option("--production", "Use sora-2-pro for production quality", false)
  .option("--count <n>", "Number of content packages per persona", "3")
  .option("--dry-run", "Preview what would be generated without API calls", false)
  .option("--copy-only", "Only generate captions/copy (no media)", false)
  .option("--video-only", "Only generate videos", false)
  .option("--image-only", "Only generate images", false)
  .option("--image <path>", "Start with a provided image")
  .option("--video <path>", "Start with a provided video")
  .option("--topic <topic>", "Topic focus for copy generation")
  .action(async (persona: string, opts) => {
    checkApiKey();

    const options = {
      production: opts.production,
      count: parseInt(opts.count, 10),
      dryRun: opts.dryRun,
      copyOnly: opts.copyOnly,
      videoOnly: opts.videoOnly,
      imageOnly: opts.imageOnly,
      inputImage: opts.image,
      inputVideo: opts.video,
      topic: opts.topic,
    };

    // Validate input files exist
    if (options.inputImage && !fs.existsSync(options.inputImage)) {
      console.error(chalk.red(`Image not found: ${options.inputImage}`));
      process.exit(1);
    }
    if (options.inputVideo && !fs.existsSync(options.inputVideo)) {
      console.error(chalk.red(`Video not found: ${options.inputVideo}`));
      process.exit(1);
    }

    console.log(chalk.bold("\n🎬 Nutra Vida Marketing Content Generator\n"));
    console.log(`Date: ${getDateDir()}`);
    console.log(`Mode: ${options.production ? "Production (sora-2-pro)" : "Draft (sora-2)"}`);
    console.log(`Count: ${options.count} per persona`);
    if (options.dryRun) console.log(chalk.yellow("DRY RUN — no API calls"));

    if (persona === "all") {
      await generateDailyAll(options);
    } else {
      await generateDaily(persona, options);
    }

    console.log(chalk.bold.green("\n✅ Done!\n"));
  });

// ==================== GENERATE ====================
const generate = program.command("generate").description("Generate a single piece of content");

generate
  .command("video")
  .description("Generate a single video")
  .requiredOption("--prompt <text>", "Video prompt")
  .option("--persona <name>", "Persona for settings", "brand")
  .option("--production", "Use sora-2-pro", false)
  .option("--image <path>", "Reference image for image-to-video")
  .option("--seconds <n>", "Video duration", "10")
  .action(async (opts) => {
    checkApiKey();
    const persona = getPersona(opts.persona);
    const outputDir = path.join(persona.contentDir, getDateDir());

    console.log(chalk.bold("\n🎬 Generating video...\n"));

    if (opts.image) {
      const { generateVideoFromImage } = await import("./scripts/sora.js");
      await generateVideoFromImage(opts.image, opts.prompt, 1, {
        model: getModel(opts.production),
        size: persona.defaultSize,
        seconds: parseInt(opts.seconds, 10),
        outputDir,
      });
    } else {
      await generateVideo(opts.prompt, 1, {
        model: getModel(opts.production),
        size: persona.defaultSize,
        seconds: parseInt(opts.seconds, 10),
        outputDir,
      });
    }

    console.log(chalk.green("\n✅ Done!\n"));
  });

generate
  .command("image")
  .description("Generate a single image")
  .requiredOption("--prompt <text>", "Image prompt")
  .option("--persona <name>", "Persona for settings", "brand")
  .action(async (opts) => {
    checkApiKey();
    const persona = getPersona(opts.persona);
    const outputDir = path.join(persona.contentDir, getDateDir());

    console.log(chalk.bold("\n🖼️  Generating image...\n"));

    await generateImage(opts.prompt, 1, {
      size: persona.defaultImageSize,
      outputDir,
    });

    console.log(chalk.green("\n✅ Done!\n"));
  });

generate
  .command("copy")
  .description("Generate post copy (captions, hashtags, comments)")
  .requiredOption("--persona <name>", "Persona")
  .option("--topic <topic>", "Topic focus")
  .option("--image <path>", "Generate copy based on an image")
  .option("--prompt <text>", "Content description for copy")
  .action(async (opts) => {
    checkApiKey();
    const persona = getPersona(opts.persona);

    console.log(chalk.bold(`\n📝 Generating ${persona.platform} copy for ${persona.name}...\n`));

    let copy;
    if (opts.image) {
      copy = await generateCopyFromImage(persona, opts.image, { topic: opts.topic });
    } else {
      copy = await generateCopy(persona, opts.prompt || opts.topic || "nutrition and meal planning", { topic: opts.topic });
    }

    console.log(chalk.bold("\nCaption:"));
    console.log(copy.caption);
    console.log(chalk.bold("\nHashtags:"));
    console.log(copy.hashtags.join(" "));
    console.log(chalk.bold("\nFirst Comment:"));
    console.log(copy.firstComment);
    if (copy.storyText.length > 0) {
      console.log(chalk.bold("\nStory Text:"));
      copy.storyText.forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
    }
    console.log(chalk.bold("\nEngagement Replies:"));
    copy.commentSuggestions.forEach((c) => console.log(`  - ${c}`));
    if (copy.articleHook) {
      console.log(chalk.bold("\nArticle Hook:"));
      console.log(copy.articleHook);
    }

    // Save to file
    const outputDir = path.join(persona.contentDir, getDateDir());
    fs.mkdirSync(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `copy-${Date.now()}.json`);
    fs.writeFileSync(outputPath, JSON.stringify(copy, null, 2));
    console.log(chalk.dim(`\nSaved to: ${outputPath}`));

    console.log(chalk.green("\n✅ Done!\n"));
  });

// ==================== NEXT (main workflow) ====================
program
  .command("next")
  .description("Get the next Sora prompt + captions ready to paste")
  .argument("[persona]", "Persona: diana, jake, or brand", "diana")
  .option("--count <n>", "Number of prompts to show", "1")
  .option("--no-copy", "Skip generating captions (just show the Sora prompt)")
  .option("--topic <topic>", "Topic focus for copy generation")
  .action(async (persona: string, opts) => {
    const p = getPersona(persona);
    const count = parseInt(opts.count, 10);

    console.log(chalk.bold(`\n📋 Next ${count} prompt(s) for ${p.name.toUpperCase()} (${p.handle})\n`));

    const prompts = selectDailyPrompts(p, count);

    if (prompts.length === 0) {
      console.log(chalk.yellow("No prompts available."));
      return;
    }

    for (let i = 0; i < prompts.length; i++) {
      const prompt = prompts[i];

      console.log(chalk.bold.cyan(`━━━ Prompt ${i + 1}/${prompts.length} ━━━`));
      console.log(chalk.dim(`Source: ${prompt.sourceFile} #${prompt.index} — ${prompt.section}`));
      console.log();

      // The Sora prompt — ready to paste
      console.log(chalk.bold("🎬 SORA PROMPT (paste into sora.com):"));
      console.log(chalk.white("─".repeat(50)));
      console.log(prompt.text);
      console.log(chalk.white("─".repeat(50)));
      console.log(chalk.dim(`Settings: ${p.defaultAspect} portrait | 8s | ${p.defaultSize}`));
      console.log();

      // Generate captions if requested
      if (opts.copy !== false) {
        if (!process.env.OPENAI_API_KEY) {
          console.log(chalk.yellow("Set OPENAI_API_KEY to auto-generate captions.\n"));
        } else {
          const copy = await generateCopy(p, prompt.text, { topic: opts.topic });

          console.log(chalk.bold("📝 CAPTION:"));
          console.log(copy.caption);
          console.log();

          console.log(chalk.bold("# HASHTAGS:"));
          console.log(copy.hashtags.join(" "));
          console.log();

          console.log(chalk.bold("💬 FIRST COMMENT:"));
          console.log(copy.firstComment);
          console.log();

          if (copy.storyText.length > 0) {
            console.log(chalk.bold("📱 STORY TEXT:"));
            copy.storyText.forEach((t, idx) => console.log(`  ${idx + 1}. ${t}`));
            console.log();
          }

          if (copy.commentSuggestions.length > 0) {
            console.log(chalk.bold("🗣️  ENGAGEMENT REPLIES:"));
            copy.commentSuggestions.forEach((c) => console.log(`  • ${c}`));
            console.log();
          }

          if (copy.articleHook) {
            console.log(chalk.bold("📄 ARTICLE HOOK:"));
            console.log(copy.articleHook);
            console.log();
          }

          // Save to file
          const outputDir = path.join(p.contentDir, getDateDir());
          fs.mkdirSync(outputDir, { recursive: true });
          const outputPath = path.join(outputDir, `prompt-${String(i + 1).padStart(2, "0")}.md`);
          const md = `# ${p.handle} — ${p.platform} (${getDateDir()})

## Sora Prompt
${prompt.text}

## Settings
- Aspect: ${p.defaultAspect}
- Duration: 8s
- Size: ${p.defaultSize}

## Caption
${copy.caption}

## Hashtags
${copy.hashtags.join(" ")}

## First Comment
${copy.firstComment}

${copy.storyText.length > 0 ? `## Story Text\n${copy.storyText.map((t, idx) => `${idx + 1}. ${t}`).join("\n")}` : ""}

## Engagement Replies
${copy.commentSuggestions.map((c) => `- ${c}`).join("\n")}

${copy.articleHook ? `## Article Hook\n${copy.articleHook}` : ""}
`;
          fs.writeFileSync(outputPath, md);
          console.log(chalk.dim(`Saved to: ${outputPath}`));
        }
      }

      // Advance rotation
      saveDailyState(p, prompt);
      console.log();
    }
  });

// ==================== LIST ====================
program
  .command("list")
  .description("List available prompt files for a persona")
  .argument("[persona]", "Persona name", "all")
  .action((persona: string) => {
    const personas = persona === "all" ? Object.keys(PERSONAS) : [persona];

    for (const name of personas) {
      const p = getPersona(name);
      const files = discoverPromptFiles(p);

      console.log(chalk.bold(`\n${p.name.toUpperCase()} (${p.handle}) — ${p.platform}`));

      if (files.length === 0) {
        console.log(chalk.dim("  No prompt files found."));
        continue;
      }

      for (const file of files) {
        const prompts = parsePromptsFromMarkdown(file);
        console.log(`  ${path.basename(file)} — ${prompts.length} prompts`);
      }
    }
    console.log();
  });

// ==================== CLEAN ====================
program
  .command("clean")
  .description("Remove generated content (videos, images, content packages)")
  .argument("[persona]", 'Persona to clean: diana, jake, brand, or "all"', "all")
  .option("--date <date>", "Only clean a specific date (YYYY-MM-DD)")
  .option("--all-dates", "Clean all dates (default: only today)")
  .option("--keep-copy", "Keep post.json and post.md files, only delete media")
  .option("--dry-run", "Show what would be deleted without deleting", false)
  .action((persona: string, opts) => {
    const personas = persona === "all" ? Object.keys(PERSONAS) : [persona];

    const dirsToClean: string[] = [];

    for (const name of personas) {
      const p = getPersona(name);

      // Content dirs (persona-level)
      const contentBase = p.contentDir;
      if (fs.existsSync(contentBase)) {
        if (opts.date) {
          const dateDir = path.join(contentBase, opts.date);
          if (fs.existsSync(dateDir)) dirsToClean.push(dateDir);
        } else if (opts.allDates) {
          dirsToClean.push(contentBase);
        } else {
          const todayDir = path.join(contentBase, getDateDir());
          if (fs.existsSync(todayDir)) dirsToClean.push(todayDir);
        }
      }
    }

    if (dirsToClean.length === 0) {
      console.log(chalk.dim("Nothing to clean."));
      return;
    }

    let totalFiles = 0;
    let totalSize = 0;

    for (const dir of dirsToClean) {
      const files = getAllFiles(dir);
      for (const file of files) {
        if (opts.keepCopy && (file.endsWith(".json") || file.endsWith(".md"))) {
          continue;
        }
        const stat = fs.statSync(file);
        totalSize += stat.size;
        totalFiles++;

        if (opts.dryRun) {
          console.log(chalk.dim(`  Would delete: ${file} (${formatBytes(stat.size)})`));
        } else {
          fs.unlinkSync(file);
        }
      }

      // Remove empty directories
      if (!opts.dryRun && !opts.keepCopy) {
        removeEmptyDirs(dir);
      }
    }

    const sizeStr = formatBytes(totalSize);
    if (opts.dryRun) {
      console.log(chalk.yellow(`\nDry run: would delete ${totalFiles} files (${sizeStr})`));
    } else {
      console.log(chalk.green(`\nCleaned ${totalFiles} files (${sizeStr})`));

      // Also clean SESSION-RESUME.md
      if (fs.existsSync("SESSION-RESUME.md") && !opts.keepCopy) {
        fs.unlinkSync("SESSION-RESUME.md");
        console.log(chalk.dim("Cleared SESSION-RESUME.md"));
      }
    }
  });

// ==================== STATUS ====================
program
  .command("status")
  .description("Show current session progress")
  .action(() => {
    if (fs.existsSync("SESSION-RESUME.md")) {
      console.log(fs.readFileSync("SESSION-RESUME.md", "utf-8"));
    } else {
      console.log(chalk.dim("No active session. Run 'daily' to start generating content."));
    }
  });

// ==================== HELPERS ====================
function checkApiKey(): void {
  if (!process.env.OPENAI_API_KEY) {
    console.error(chalk.red("OPENAI_API_KEY is not set."));
    console.error(chalk.dim("Set it in your environment or create a .env file in the marketing/ directory."));
    console.error(chalk.dim("  export OPENAI_API_KEY=sk-proj-..."));
    console.error(chalk.dim("  # or"));
    console.error(chalk.dim("  echo 'OPENAI_API_KEY=sk-proj-...' > .env"));
    process.exit(1);
  }
}

function getAllFiles(dir: string): string[] {
  const files: string[] = [];
  if (!fs.existsSync(dir)) return files;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

function removeEmptyDirs(dir: string): void {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    if (fs.statSync(fullPath).isDirectory()) {
      removeEmptyDirs(fullPath);
    }
  }
  if (fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

program.parse();
