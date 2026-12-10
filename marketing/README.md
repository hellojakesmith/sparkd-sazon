# Nutra Vida Marketing — Content Generation CLI

Generate complete social media content packages (videos, images, captions, hashtags, comments) for Nutra Vida personas using OpenAI Sora, DALL-E 3, and GPT-4o.

## Setup

```bash
cd marketing
npm install
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY
```

Requires an OpenAI API key with access to Sora, DALL-E 3, and GPT-4o.

## Quick Start

```bash
# Preview what would be generated (no API calls)
npx tsx cli.ts daily --dry-run

# Generate 3 content packages for all personas
npx tsx cli.ts daily

# Generate for a specific persona
npx tsx cli.ts daily diana
npx tsx cli.ts daily jake

# Production quality (sora-2-pro)
npx tsx cli.ts daily diana --production
```

## Personas

| Persona | Handle | Platform | Default Format |
|---------|--------|----------|---------------|
| Diana | @getsparkd918 | Instagram | 9:16 portrait |
| Jake | @hellojakesmith | LinkedIn | 16:9 landscape |
| Brand | @getsparkd | Multi-platform | 9:16 portrait |

## Commands

### Daily Content Generation

```bash
# Generate everything from scratch
npx tsx cli.ts daily                        # All personas, 3 packages each
npx tsx cli.ts daily diana --count 2        # 2 packages for Diana
npx tsx cli.ts daily jake --production      # Production quality

# Start with your own media
npx tsx cli.ts daily diana --image diana/reference/meal-photo.jpg
npx tsx cli.ts daily jake --video jake/reference/demo-clip.mp4

# Generate specific content types only
npx tsx cli.ts daily --copy-only            # Captions, hashtags, comments only
npx tsx cli.ts daily --video-only           # Videos only
npx tsx cli.ts daily --image-only           # Images only

# Preview without API calls
npx tsx cli.ts daily --dry-run
```

### Single Content Generation

```bash
# Single video
npx tsx cli.ts generate video --prompt "A woman making a smoothie" --persona diana

# Image-to-video
npx tsx cli.ts generate video --prompt "Scene description" --image reference/photo.jpg --persona diana

# Single image
npx tsx cli.ts generate image --prompt "Flat-lay of healthy meal" --persona diana

# Just copy (cheapest — GPT-4o only)
npx tsx cli.ts generate copy --persona diana --topic "meal prep tips"
npx tsx cli.ts generate copy --persona jake --image jake/reference/photo.jpg
```

### Utilities

```bash
npx tsx cli.ts list                 # Show all prompt files
npx tsx cli.ts list diana           # Show Diana's prompt files
npx tsx cli.ts status               # Show current session progress
```

## Input Modes

### From Scratch (default)
Picks a prompt from the library, generates video (Sora), image (DALL-E), and all copy (GPT-4o).

### Start with Image (`--image`)
Uses your image as the base. Generates a video from it (Sora image-to-video) and writes captions/hashtags/comments around it.

### Start with Video (`--video`)
Uses your video as the base. Generates a still image and writes all copy around the content.

## Output

Each run creates a dated content package:

```
diana/content/2026-04-15/
├── reel-01.mp4           # Video
├── reel-01-thumb.jpg     # Thumbnail
├── feed-post-01.jpg      # Image
├── post-01.json          # Structured data (for automation)
└── post-01.md            # Human-readable preview
```

The `post.md` file contains the caption, hashtags, first comment, story text, and engagement reply suggestions — ready to copy-paste when posting.

## Prompt Library

Prompts rotate automatically so daily content doesn't repeat:

- `diana/prompts/reels.md` — 12 Instagram Reel prompts
- `diana/prompts/stories.md` — 7 Story prompts
- `diana/prompts/feed-posts.md` — 6 Feed post prompts
- `jake/prompts/linkedin-videos.md` — 10 LinkedIn video prompts
- `jake/prompts/linkedin-articles.md` — 6 Article companion prompts
- `prompts/social-media.md` — 10 Social media prompts
- `prompts/app-demos.md` — 8 App demo prompts
- `prompts/brand-story.md` — 6 Brand story prompts
- `prompts/testimonials.md` — 7 Testimonial prompts

## API Models

| Model | Use Case | Cost |
|-------|----------|------|
| sora-2 | Draft iteration (default) | Lower |
| sora-2-pro | Final marketing assets (`--production`) | Higher |
| dall-e-3 | Image generation | Standard |
| gpt-4o | Copy, captions, hashtags | Standard |

## Scheduling (Optional)

For automated daily runs, add a cron job:

```bash
# Every day at 6am
0 6 * * * cd /path/to/marketing && npx tsx cli.ts daily --production >> /tmp/nutra-vida-marketing.log 2>&1
```

## API Note

The Sora 2 Videos API is scheduled for deprecation on September 24, 2026. Check OpenAI for successor APIs.
