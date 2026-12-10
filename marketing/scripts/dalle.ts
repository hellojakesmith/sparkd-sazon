/**
 * Image generation — routes everything through Sora.
 * DALL-E has been removed due to poor quality for people/marketing content.
 * Sora generates a short video clip, and we extract the first frame as a still.
 */
import * as fs from "fs";
import * as path from "path";
import { type PersonaConfig, slugify } from "./config.js";
import { generateVideo, rewritePromptForCharacter, type VideoOptions } from "./sora.js";

export interface ImageResult {
  file: string | null;
  prompt: string;
  source: "sora-still" | "provided";
  error?: string;
}

/**
 * Generate a still image using Sora.
 * Creates a short video and saves the thumbnail as the image.
 */
export async function generateImage(
  prompt: string,
  index: number,
  options: { size: string; outputDir: string },
  persona?: PersonaConfig
): Promise<ImageResult> {
  console.log(`  [image] Generating still via Sora...`);

  // Use Sora to generate a very short clip — the thumbnail becomes our still image
  const videoOptions: VideoOptions = {
    model: "sora-2", // Use fast model for stills — we only need the thumbnail
    size: options.size,
    seconds: 4, // Shortest allowed (4, 8, or 12) — we just want the thumbnail
    outputDir: options.outputDir,
  };

  const result = await generateVideo(prompt, index, videoOptions, persona);

  if (result.thumbnail) {
    // We got a thumbnail — that's our still image
    console.log(`  [image] Still extracted from Sora thumbnail: ${result.thumbnail}`);
    return {
      file: result.thumbnail,
      prompt: result.prompt,
      source: "sora-still",
    };
  }

  if (result.file) {
    // No thumbnail but we have the video — still counts as content
    console.log(`  [image] No thumbnail available, using video file: ${result.file}`);
    return {
      file: result.file,
      prompt: result.prompt,
      source: "sora-still",
    };
  }

  return {
    file: null,
    prompt,
    source: "sora-still",
    error: result.error || "Sora generation failed",
  };
}

/**
 * Adapt a video prompt into a still image prompt.
 * Strips motion-related language and focuses on the visual scene.
 */
export function adaptPromptForStill(videoPrompt: string): string {
  return videoPrompt
    .replace(
      /\b(slow[- ]?motion|time[- ]?lapse|panning|tracking shot|zoom[s]? (in|out)|camera (pulls|moves|follows)|transitioning)\b/gi,
      ""
    )
    .replace(/\b(video|clip|reel|footage)\b/gi, "photo")
    .replace(/\s{2,}/g, " ")
    .trim();
}
