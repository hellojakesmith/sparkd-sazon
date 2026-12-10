import OpenAI from "openai";
import * as fs from "fs";
import * as path from "path";
import {
  type PersonaConfig,
  POLL_INTERVAL_MS,
  MAX_POLL_ATTEMPTS,
  DRAFT_MODEL,
  PROD_MODEL,
  slugify,
} from "./config.js";

const openai = new OpenAI();
const API_BASE = "https://api.openai.com/v1";

export interface VideoOptions {
  model: string;
  size: string;
  seconds: number;
  outputDir: string;
}

export interface VideoResult {
  file: string | null;
  thumbnail: string | null;
  prompt: string;
  source: "sora" | "provided";
  error?: string;
}

// ==================== REFERENCE IMAGE ====================

export function findReferenceImage(persona: PersonaConfig): string | null {
  const dir = persona.referenceDir;
  if (!fs.existsSync(dir)) return null;
  const images = fs
    .readdirSync(dir)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort();
  return images.length > 0 ? path.join(dir, images[0]) : null;
}

// ==================== PROMPT REWRITING ====================

/**
 * Rewrite prompt to use @handles for Sora character recognition.
 * Replaces generic person descriptions with the persona's Sora handle.
 */
export function rewritePromptForCharacter(
  prompt: string,
  persona: PersonaConfig
): string {
  const handle = persona.handle;
  let rewritten = prompt;

  if (persona.name === "diana") {
    // Replace "Diana" with handle
    rewritten = rewritten.replace(/\bDiana\b/g, handle);
    // Replace generic female references
    rewritten = rewritten
      .replace(/\b(A |The |a |the )?(young |fit )?(woman|girl|lady)\b/gi, handle)
      .replace(/\bShe\b/g, handle)
      .replace(/\bshe\b/g, handle);
    // DON'T replace "her" globally — it breaks possessives like "her kitchen", "her phone"
  } else if (persona.name === "jake") {
    rewritten = rewritten.replace(/\bJake\b/g, handle);
    rewritten = rewritten
      .replace(/\b(A |The |a |the )?(young |fit )?(man|guy|gentleman)\b/gi, handle)
      .replace(/\bHe\b/g, handle)
      .replace(/\bhe\b/g, handle);
  }

  // Clean up double handles
  rewritten = rewritten
    .replace(new RegExp(`${handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s+${handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})+`, "g"), handle)
    .replace(/\s{2,}/g, " ")
    .trim();

  return rewritten;
}

// ==================== VIDEO GENERATION ====================

/**
 * Generate a video using Sora.
 * If persona has a reference photo → uploads it first, then uses input_reference.
 * Otherwise → text-to-video.
 */
export async function generateVideo(
  prompt: string,
  index: number,
  options: VideoOptions,
  persona?: PersonaConfig
): Promise<VideoResult> {
  const finalPrompt = persona ? rewritePromptForCharacter(prompt, persona) : prompt;

  console.log(`  [sora] Generating video ${index}...`);
  console.log(`  [sora] Model: ${options.model}`);
  console.log(`  [sora] Prompt: ${finalPrompt.slice(0, 120)}...`);

  // If persona has a reference photo, use image-to-video
  if (persona) {
    const refImage = findReferenceImage(persona);
    if (refImage) {
      console.log(`  [sora] Using ${persona.name}'s reference photo: ${refImage}`);
      return callSoraWithImage(finalPrompt, index, options, refImage);
    }
    console.warn(`  [sora] No reference photo in ${persona.referenceDir}/ — text-to-video only`);
  }

  return callSoraTextOnly(finalPrompt, index, options);
}

/**
 * Generate a video from a specific image (image-to-video).
 */
export async function generateVideoFromImage(
  imagePath: string,
  prompt: string,
  index: number,
  options: VideoOptions
): Promise<VideoResult> {
  return callSoraWithImage(prompt, index, options, imagePath);
}

// ==================== API CALLS ====================

/**
 * Text-to-video: POST /videos with prompt only.
 *
 * Correct params per API errors:
 * - prompt: string (required)
 * - model: string
 * - size: string (e.g. "1080x1920")
 * - seconds: number
 */
async function callSoraTextOnly(
  prompt: string,
  index: number,
  options: VideoOptions
): Promise<VideoResult> {
  try {
    const body = {
      model: options.model,
      prompt,
      size: options.size,
      seconds: String(options.seconds),
    };

    console.log(`  [sora] POST /videos (text-to-video)...`);
    const response = await fetch(`${API_BASE}/videos`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error(`  [sora] Failed (${response.status}): ${err.slice(0, 200)}`);
      return { file: null, thumbnail: null, prompt, source: "sora", error: `API error ${response.status}: ${err.slice(0, 150)}` };
    }

    const data = (await response.json()) as { id: string };
    console.log(`  [sora] Video ID: ${data.id}`);
    return await pollAndDownload(data.id, prompt, index, options);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`  [sora] Error: ${msg}`);
    return { file: null, thumbnail: null, prompt, source: "sora", error: msg };
  }
}

/**
 * Image-to-video: Upload the image first, then POST /videos with input_reference.
 *
 * Per API docs:
 * - Upload image via POST /files with purpose "vision"
 * - Then pass { input_reference: { file_id: "file_xxx" } } in the /videos call
 * - Image must match target resolution
 */
async function callSoraWithImage(
  prompt: string,
  index: number,
  options: VideoOptions,
  imagePath: string
): Promise<VideoResult> {
  try {
    // Step 1: Upload the reference image
    console.log(`  [sora] Uploading reference image...`);
    const fileId = await uploadImageFile(imagePath);

    if (!fileId) {
      console.warn(`  [sora] Image upload failed, falling back to text-to-video`);
      return callSoraTextOnly(prompt, index, options);
    }

    console.log(`  [sora] Uploaded: ${fileId}`);

    // Step 2: Create video with input_reference
    const body = {
      model: options.model,
      prompt,
      size: options.size,
      seconds: String(options.seconds),
      input_reference: {
        file_id: fileId,
      },
    };

    console.log(`  [sora] POST /videos (image-to-video)...`);
    const response = await fetch(`${API_BASE}/videos`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn(`  [sora] Image-to-video failed (${response.status}): ${err.slice(0, 200)}`);
      console.log(`  [sora] Falling back to text-to-video...`);
      return callSoraTextOnly(prompt, index, options);
    }

    const data = (await response.json()) as { id: string };
    console.log(`  [sora] Video ID: ${data.id}`);
    return await pollAndDownload(data.id, prompt, index, options);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`  [sora] Error: ${msg}`);
    console.log(`  [sora] Falling back to text-to-video...`);
    return callSoraTextOnly(prompt, index, options);
  }
}

/**
 * Upload an image file to OpenAI for use as input_reference.
 */
async function uploadImageFile(imagePath: string): Promise<string | null> {
  try {
    const formData = new FormData();
    const fileBuffer = fs.readFileSync(imagePath);
    const mimeType = imagePath.endsWith(".png") ? "image/png" : "image/jpeg";
    const blob = new Blob([fileBuffer], { type: mimeType });
    formData.append("file", blob, path.basename(imagePath));
    formData.append("purpose", "vision");

    const response = await fetch(`${API_BASE}/files`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn(`  [sora] File upload failed (${response.status}): ${err.slice(0, 150)}`);
      return null;
    }

    const data = (await response.json()) as { id: string };
    return data.id;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`  [sora] File upload error: ${msg}`);
    return null;
  }
}

// ==================== POLLING & DOWNLOAD ====================

async function pollAndDownload(
  videoId: string,
  prompt: string,
  index: number,
  options: VideoOptions
): Promise<VideoResult> {
  let status = "queued";
  let attempts = 0;

  while (status !== "completed" && attempts < MAX_POLL_ATTEMPTS) {
    await sleep(POLL_INTERVAL_MS);
    attempts++;

    try {
      const checkRes = await fetch(`${API_BASE}/videos/${videoId}`, {
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      });
      if (checkRes.ok) {
        const data = (await checkRes.json()) as { status: string };
        status = data.status;
      }
    } catch {
      console.log(`  [sora] Poll error, retrying...`);
    }

    console.log(`  [sora] Poll ${attempts}: ${status}`);

    if (status === "failed") {
      return { file: null, thumbnail: null, prompt, source: "sora", error: "Generation failed" };
    }
  }

  if (status !== "completed") {
    return { file: null, thumbnail: null, prompt, source: "sora", error: "Timed out" };
  }

  // Download video
  fs.mkdirSync(options.outputDir, { recursive: true });
  const slug = slugify(prompt);
  const filename = `${slug}-${String(index).padStart(2, "0")}.mp4`;
  const filePath = path.join(options.outputDir, filename);

  const contentRes = await fetch(`${API_BASE}/videos/${videoId}/content`, {
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
  });

  if (!contentRes.ok) {
    return { file: null, thumbnail: null, prompt, source: "sora", error: `Download failed: ${contentRes.status}` };
  }

  fs.writeFileSync(filePath, Buffer.from(await contentRes.arrayBuffer()));
  console.log(`  [sora] Saved: ${filePath}`);

  // Download thumbnail
  let thumbPath: string | null = null;
  try {
    const thumbRes = await fetch(
      `${API_BASE}/videos/${videoId}/content?variant=thumbnail`,
      { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } }
    );
    if (thumbRes.ok) {
      const thumbFilename = `${slug}-${String(index).padStart(2, "0")}-thumb.jpg`;
      thumbPath = path.join(options.outputDir, thumbFilename);
      fs.writeFileSync(thumbPath, Buffer.from(await thumbRes.arrayBuffer()));
      console.log(`  [sora] Thumbnail: ${thumbPath}`);
    }
  } catch {
    // Thumbnail is optional
  }

  return { file: filePath, thumbnail: thumbPath, prompt, source: "sora" };
}

export function getModel(production: boolean): string {
  return production ? PROD_MODEL : DRAFT_MODEL;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
