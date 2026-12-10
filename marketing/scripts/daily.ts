import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";
import {
  type PersonaConfig,
  PERSONAS,
  getDateDir,
  getPersona,
} from "./config.js";
import { selectDailyPrompts, saveDailyState, type PromptItem } from "./prompts.js";
import { generateVideo, generateVideoFromImage, getModel, type VideoResult } from "./sora.js";
import { generateImage, adaptPromptForStill, type ImageResult } from "./dalle.js";
import { generateCopy, generateCopyFromImage, type PostCopy } from "./copy.js";
import { writeSession, type SessionEntry } from "./session.js";

export interface DailyOptions {
  production: boolean;
  count: number;
  dryRun: boolean;
  copyOnly: boolean;
  videoOnly: boolean;
  imageOnly: boolean;
  inputImage?: string;
  inputVideo?: string;
  topic?: string;
}

export interface ContentPackage {
  persona: string;
  platform: string;
  date: string;
  input: { type: "image" | "video" | "scratch"; source: string } | null;
  video: { file: string | null; source: string; prompt: string };
  image: { file: string | null; source: string; prompt: string };
  copy: PostCopy;
}

/**
 * Generate daily content for a single persona.
 */
export async function generateDaily(
  personaName: string,
  options: DailyOptions
): Promise<ContentPackage[]> {
  const persona = getPersona(personaName);
  const dateDir = getDateDir();
  const outputDir = path.join(persona.contentDir, dateDir);
  const model = getModel(options.production);
  const packages: ContentPackage[] = [];

  console.log(chalk.bold(`\n=== ${persona.name.toUpperCase()} (${persona.platform}) ===`));
  console.log(`Handle: ${persona.handle}`);
  console.log(`Model: ${model}`);
  console.log(`Output: ${outputDir}`);

  // Determine input mode
  const hasInputImage = !!options.inputImage;
  const hasInputVideo = !!options.inputVideo;

  if (hasInputImage) {
    console.log(`Input: image — ${options.inputImage}`);
  } else if (hasInputVideo) {
    console.log(`Input: video — ${options.inputVideo}`);
  } else {
    console.log(`Input: generating from scratch`);
  }

  // Select prompts
  const prompts = selectDailyPrompts(persona, options.count);
  if (prompts.length === 0) {
    console.log(chalk.yellow("  No prompts available. Skipping."));
    return [];
  }

  console.log(`Prompts: ${prompts.length} selected\n`);

  if (options.dryRun) {
    printDryRun(persona, prompts, options);
    return [];
  }

  fs.mkdirSync(outputDir, { recursive: true });

  const sessionEntries: SessionEntry[] = [];

  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    const idx = i + 1;
    console.log(chalk.cyan(`\n--- Package ${idx}/${prompts.length} ---`));
    console.log(`Prompt: ${prompt.text.slice(0, 80)}...`);
    console.log(`Source: ${prompt.sourceFile} #${prompt.index}`);

    let videoResult: VideoResult = { file: null, thumbnail: null, prompt: prompt.text, source: "sora" };
    let imageResult: ImageResult = { file: null, prompt: prompt.text, source: "dalle" };
    let copy: PostCopy = { caption: "", hashtags: [], firstComment: "", storyText: [], commentSuggestions: [], articleHook: null };

    // === MODE A: Start with provided image ===
    if (hasInputImage && !options.copyOnly) {
      // Copy the provided image
      const imgExt = path.extname(options.inputImage!);
      const imgDest = path.join(outputDir, `feed-post-${String(idx).padStart(2, "0")}${imgExt}`);
      fs.copyFileSync(options.inputImage!, imgDest);
      imageResult = { file: imgDest, prompt: "provided", source: "provided" };
      console.log(`  [image] Copied provided image to ${imgDest}`);

      // Generate video from the image (unless copy-only or image-only)
      if (!options.imageOnly) {
        videoResult = await generateVideoFromImage(options.inputImage!, prompt.text, idx, {
          model,
          size: persona.defaultSize,
          seconds: 8,
          outputDir,
        });
      }
    }
    // === MODE B: Start with provided video ===
    else if (hasInputVideo && !options.copyOnly) {
      // Copy the provided video
      const vidDest = path.join(outputDir, `reel-${String(idx).padStart(2, "0")}.mp4`);
      fs.copyFileSync(options.inputVideo!, vidDest);
      videoResult = { file: vidDest, thumbnail: null, prompt: "provided", source: "provided" };
      console.log(`  [video] Copied provided video to ${vidDest}`);

      // Generate a still image (unless video-only) — passes persona for reference
      if (!options.videoOnly) {
        const stillPrompt = adaptPromptForStill(prompt.text);
        imageResult = await generateImage(stillPrompt, idx, {
          size: persona.defaultImageSize,
          outputDir,
        }, persona);
      }
    }
    // === MODE C: Generate from scratch ===
    else if (!options.copyOnly) {
      // Generate video (unless image-only) — passes persona for character consistency
      if (!options.imageOnly) {
        videoResult = await generateVideo(prompt.text, idx, {
          model,
          size: persona.defaultSize,
          seconds: 8,
          outputDir,
        }, persona);
      }

      // Generate image (unless video-only) — passes persona for reference image
      if (!options.videoOnly) {
        const stillPrompt = adaptPromptForStill(prompt.text);
        imageResult = await generateImage(stillPrompt, idx, {
          size: persona.defaultImageSize,
          outputDir,
        }, persona);
      }
    }

    // === Generate copy ===
    if (!options.videoOnly && !options.imageOnly) {
      if (hasInputImage) {
        copy = await generateCopyFromImage(persona, options.inputImage!, { topic: options.topic });
      } else {
        copy = await generateCopy(persona, prompt.text, { topic: options.topic });
      }
    }

    // === Save content package ===
    const pkg: ContentPackage = {
      persona: persona.name,
      platform: persona.platform,
      date: dateDir,
      input: hasInputImage
        ? { type: "image", source: options.inputImage! }
        : hasInputVideo
          ? { type: "video", source: options.inputVideo! }
          : null,
      video: { file: videoResult.file, source: videoResult.source, prompt: prompt.text },
      image: { file: imageResult.file, source: imageResult.source, prompt: prompt.text },
      copy,
    };

    // Save post.json
    const jsonPath = path.join(outputDir, `post-${String(idx).padStart(2, "0")}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(pkg, null, 2));

    // Save post.md (human-readable)
    const mdPath = path.join(outputDir, `post-${String(idx).padStart(2, "0")}.md`);
    fs.writeFileSync(mdPath, renderPostMarkdown(pkg, idx));

    packages.push(pkg);

    // Track session
    sessionEntries.push({
      index: idx,
      persona: persona.name,
      prompt: prompt.text,
      videoStatus: videoResult.file ? "Done" : videoResult.error || "Skipped",
      imageStatus: imageResult.file ? "Done" : imageResult.error || "Skipped",
      copyStatus: copy.caption ? "Done" : "Skipped",
      videoFile: videoResult.file || "",
      imageFile: imageResult.file || "",
    });

    // Update session resume
    writeSession(sessionEntries, idx + 1, `Generated ${persona.name} #${idx}`);

    // Save daily state for rotation
    saveDailyState(persona, prompt);

    console.log(chalk.green(`  Package ${idx} complete.`));
  }

  printSummary(persona, packages, outputDir);
  return packages;
}

/**
 * Generate daily content for all personas.
 */
export async function generateDailyAll(options: DailyOptions): Promise<void> {
  for (const name of Object.keys(PERSONAS)) {
    await generateDaily(name, options);
  }
}

function printDryRun(persona: PersonaConfig, prompts: PromptItem[], options: DailyOptions): void {
  console.log(chalk.yellow("\n  DRY RUN — no API calls will be made\n"));
  for (let i = 0; i < prompts.length; i++) {
    const p = prompts[i];
    console.log(chalk.dim(`  ${i + 1}. [${p.sourceFile}] ${p.text.slice(0, 80)}...`));
    if (!options.copyOnly && !options.imageOnly) {
      console.log(chalk.dim(`     → Video: ${persona.defaultSize}, ${options.production ? "sora-2-pro" : "sora-2"}`));
    }
    if (!options.copyOnly && !options.videoOnly) {
      console.log(chalk.dim(`     → Image: ${persona.defaultImageSize}, dall-e-3`));
    }
    if (!options.videoOnly && !options.imageOnly) {
      console.log(chalk.dim(`     → Copy: gpt-4o (${persona.platform} style)`));
    }
  }
}

function printSummary(persona: PersonaConfig, packages: ContentPackage[], outputDir: string): void {
  const videos = packages.filter((p) => p.video.file).length;
  const images = packages.filter((p) => p.image.file).length;
  const copies = packages.filter((p) => p.copy.caption).length;

  console.log(chalk.bold(`\n--- ${persona.name.toUpperCase()} Summary ---`));
  console.log(`  Videos: ${videos}/${packages.length}`);
  console.log(`  Images: ${images}/${packages.length}`);
  console.log(`  Copy:   ${copies}/${packages.length}`);
  console.log(`  Output: ${outputDir}`);
}

function renderPostMarkdown(pkg: ContentPackage, index: number): string {
  const platformLabel = pkg.platform === "instagram" ? "Instagram" : pkg.platform === "linkedin" ? "LinkedIn" : "Multi-Platform";

  return `# ${pkg.persona.charAt(0).toUpperCase() + pkg.persona.slice(1)} — ${platformLabel} Post (${pkg.date}) #${index}

## Caption
${pkg.copy.caption || "_Not generated_"}

## Hashtags
${pkg.copy.hashtags.length > 0 ? pkg.copy.hashtags.join(" ") : "_Not generated_"}

## First Comment
${pkg.copy.firstComment || "_Not generated_"}

${pkg.copy.storyText.length > 0 ? `## Story Text\n${pkg.copy.storyText.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : ""}

## Engagement Replies
${pkg.copy.commentSuggestions.length > 0 ? pkg.copy.commentSuggestions.map((c) => `- ${c}`).join("\n") : "_Not generated_"}

${pkg.copy.articleHook ? `## Article Hook\n${pkg.copy.articleHook}` : ""}

## Media
- Video: ${pkg.video.file ? path.basename(pkg.video.file) + ` (${pkg.video.source})` : "_Not generated_"}
- Image: ${pkg.image.file ? path.basename(pkg.image.file) + ` (${pkg.image.source})` : "_Not generated_"}
`;
}
