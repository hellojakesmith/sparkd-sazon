export interface PersonaConfig {
  name: string;
  handle: string;
  platform: "instagram" | "linkedin" | "multi";
  promptsDir: string;
  contentDir: string;
  referenceDir: string;
  defaultAspect: "9:16" | "16:9" | "1:1";
  defaultSize: string;
  defaultImageSize: string;
  dailyPromptFiles: string[];
  copyStyle: string;
  /** Description of the person for prompt context */
  appearance: string;
}

export const PERSONAS: Record<string, PersonaConfig> = {
  diana: {
    name: "diana",
    handle: "@getsparkd918",
    platform: "instagram",
    promptsDir: "diana/prompts",
    contentDir: "diana/content",
    referenceDir: "diana/reference",
    defaultAspect: "9:16",
    defaultSize: "720x1280",       // sora-2 supports: 720x1280, 1280x720
    defaultImageSize: "720x1280",
    dailyPromptFiles: ["reels.md", "stories.md", "feed-posts.md"],
    copyStyle:
      "Diana's real voice — direct, confident, no-BS nutrition educator. She talks TO her audience like a friend. Uses emojis freely (💪🔥❤️🤗). Says things like 'Let\'s keep going!!!!', 'still working on me FOR me'. References her journey, her tribe, the Nutra Vida community. Bold hook energy — 'Skipping meals it\'s not a flex, it\'s a RED FLAG', 'Don\'t get fooled by the packaging'. Mix hype with real talk. Always genuine, never corporate.",
    appearance:
      "Diana — use her reference photo in diana/reference/ as the first frame for all video generation.",
  },
  jake: {
    name: "jake",
    handle: "@hellojakesmith",
    platform: "linkedin",
    promptsDir: "jake/prompts",
    contentDir: "jake/content",
    referenceDir: "jake/reference",
    defaultAspect: "16:9",
    defaultSize: "1280x720",       // sora-2 supports: 720x1280, 1280x720
    defaultImageSize: "1280x720",
    dailyPromptFiles: ["linkedin-videos.md", "linkedin-articles.md"],
    copyStyle:
      "LinkedIn founder/builder — professional but personal, transparent about the journey. Minimal hashtags (3-5 max). Thought-provoking hooks. Share lessons learned.",
    appearance:
      "Jake — use his reference photo in jake/reference/ as the first frame for all video generation.",
  },
  brand: {
    name: "brand",
    handle: "@getsparkd",
    platform: "multi",
    promptsDir: "prompts",
    contentDir: "content",
    referenceDir: "reference",
    defaultAspect: "9:16",
    defaultSize: "720x1280",
    defaultImageSize: "720x1280",
    dailyPromptFiles: ["social-media.md", "app-demos.md"],
    copyStyle:
      "Brand voice — clean, modern, aspirational but approachable. Health-positive without being preachy. Generate both Instagram and LinkedIn versions of captions.",
    appearance: "",
  },
};

export const DRAFT_MODEL = "sora-2";
export const PROD_MODEL = "sora-2-pro";
export const DEFAULT_SECONDS = 8; // Sora accepts: 4, 8, or 12
export const POLL_INTERVAL_MS = 15_000;
export const MAX_POLL_ATTEMPTS = 60;

export function getDateDir(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function getPersona(name: string): PersonaConfig {
  const persona = PERSONAS[name];
  if (!persona) {
    throw new Error(
      `Unknown persona: ${name}. Available: ${Object.keys(PERSONAS).join(", ")}`
    );
  }
  return persona;
}
