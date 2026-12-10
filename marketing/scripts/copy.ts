import OpenAI from "openai";
import * as fs from "fs";
import { type PersonaConfig } from "./config.js";

const openai = new OpenAI();

export interface PostCopy {
  caption: string;
  hashtags: string[];
  firstComment: string;
  storyText: string[];
  commentSuggestions: string[];
  articleHook: string | null;
}

/**
 * Generate complete post copy for a persona using GPT-4o.
 */
export async function generateCopy(
  persona: PersonaConfig,
  prompt: string,
  options: { topic?: string; imageDescription?: string }
): Promise<PostCopy> {
  console.log(`  [copy] Generating ${persona.platform} copy for ${persona.name}...`);

  const context = options.imageDescription
    ? `The post features this visual: ${options.imageDescription}`
    : `The post features this content: ${prompt.slice(0, 200)}`;

  const systemPrompt = `You are a social media content strategist for Nutra Vida, a nutrition tracking app.

Persona: ${persona.name} (${persona.handle})
Platform: ${persona.platform}
Voice: ${persona.copyStyle}

Generate a complete content package in JSON format with these exact fields:
- caption: The main post caption (2-4 sentences for Instagram, 3-6 sentences for LinkedIn)
- hashtags: Array of 10-15 relevant hashtags for Instagram, or 3-5 for LinkedIn
- firstComment: The first comment to post (extra hashtags + call-to-action for Instagram, engagement question for LinkedIn)
- storyText: Array of 2-3 short text overlays for Instagram Stories (or empty for LinkedIn)
- commentSuggestions: Array of 3 reply templates for engaging with comments
- articleHook: Opening paragraph for a LinkedIn article (null for Instagram)

${options.topic ? `Topic focus: ${options.topic}` : ""}

Important:
- Always mention @getsparkd or Nutra Vida naturally in the caption
- Captions should feel authentic, not salesy
- Hashtags should mix popular tags with niche nutrition/wellness ones
- For LinkedIn, focus on value and storytelling over promotion`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `${context}\n\nGenerate the complete content package as JSON.`,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.8,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response from GPT-4o");
    }

    const parsed = JSON.parse(content) as PostCopy;

    // Ensure all fields exist with defaults
    return {
      caption: parsed.caption || "",
      hashtags: parsed.hashtags || [],
      firstComment: parsed.firstComment || "",
      storyText: parsed.storyText || [],
      commentSuggestions: parsed.commentSuggestions || [],
      articleHook: parsed.articleHook || null,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`  [copy] Error: ${msg}`);
    return {
      caption: "",
      hashtags: [],
      firstComment: "",
      storyText: [],
      commentSuggestions: [],
      articleHook: null,
    };
  }
}

/**
 * Generate copy based on a provided image (analyzes the image with GPT-4o vision).
 */
export async function generateCopyFromImage(
  persona: PersonaConfig,
  imagePath: string,
  options: { topic?: string }
): Promise<PostCopy> {
  console.log(`  [copy] Analyzing image for copy: ${imagePath}`);

  const imageData = fs.readFileSync(imagePath);
  const base64 = imageData.toString("base64");
  const mimeType = imagePath.endsWith(".png") ? "image/png" : "image/jpeg";

  const systemPrompt = `You are a social media content strategist for Nutra Vida, a nutrition tracking app.

Persona: ${persona.name} (${persona.handle})
Platform: ${persona.platform}
Voice: ${persona.copyStyle}

Look at this image and generate a complete content package in JSON format:
- caption: The main post caption
- hashtags: Array of relevant hashtags
- firstComment: First comment (extra hashtags + CTA for Instagram, engagement question for LinkedIn)
- storyText: Array of 2-3 short story text overlays (empty for LinkedIn)
- commentSuggestions: Array of 3 reply templates
- articleHook: LinkedIn article opening paragraph (null for Instagram)

${options.topic ? `Topic focus: ${options.topic}` : ""}
Always mention @getsparkd or Nutra Vida naturally.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${base64}` },
            },
            {
              type: "text",
              text: "Generate the complete content package as JSON based on this image.",
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.8,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("No response from GPT-4o");

    const parsed = JSON.parse(content) as PostCopy;
    return {
      caption: parsed.caption || "",
      hashtags: parsed.hashtags || [],
      firstComment: parsed.firstComment || "",
      storyText: parsed.storyText || [],
      commentSuggestions: parsed.commentSuggestions || [],
      articleHook: parsed.articleHook || null,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`  [copy] Error: ${msg}`);
    return {
      caption: "",
      hashtags: [],
      firstComment: "",
      storyText: [],
      commentSuggestions: [],
      articleHook: null,
    };
  }
}
