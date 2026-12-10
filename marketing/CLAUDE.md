# Nutra Vida Marketing — Sora Video Generation Workflow

## Tools
- Video generation: OpenAI Sora API (sora-2 and sora-2-pro models)
- Image generation: OpenAI DALL-E 3 (for thumbnails/stills)
- Browser automation: Playwright MCP (fallback for sora.com web UI)

## API Configuration
- API Key env var: OPENAI_API_KEY
- Base URL: https://api.openai.com/v1
- Endpoints:
  - POST /videos — create video
  - GET /videos/{video_id} — poll status
  - GET /videos/{video_id}/content — download MP4
  - POST /videos/characters — upload reusable characters
  - POST /videos/extensions — extend existing videos
  - POST /videos/edits — modify existing videos

## Default Video Settings
- Model: sora-2 (fast iteration / social content)
- Model (production): sora-2-pro (high quality / marketing assets)
- Aspect ratio: 9:16 (portrait, mobile-first)
- Size: 1080x1920 (sora-2-pro) or 720x1280 (sora-2)
- Duration: 10s default (supports up to 20s)
- Characters: Upload reusable character assets for consistency

## Video Generation Workflow (API)
1. Load prompts from /marketing/prompts/ directory
2. For each prompt:
   a. Call POST /videos with model, prompt, size, seconds
   b. Poll GET /videos/{video_id} every 15 seconds until status is "completed"
   c. On completion, download MP4 via GET /videos/{video_id}/content
   d. Save to /marketing/videos/YYYY-MM-DD/
   e. Rename file using prompt keyword + index (e.g. meal-prep-01.mp4)
   f. Download thumbnail via ?variant=thumbnail
   g. Save thumbnail to /marketing/images/YYYY-MM-DD/
   h. Log progress to SESSION-RESUME.md
   i. Wait 2 seconds before next generation
3. After batch completes, update SESSION-RESUME.md with final status

## Video Generation Workflow (Browser Fallback — sora.com)
Use this only if the API is unavailable or for features not yet in the API.
1. Navigate to sora.com
2. Log in if needed
3. Click "Create" to start a new video
4. For each prompt:
   a. Clear the prompt input field via JS
   b. Take screenshot to verify field is empty
   c. Type prompt slowly
   d. Set resolution, duration, and aspect ratio
   e. Click Generate
   f. Poll every 15 seconds until video is ready
   g. Click download and save to /marketing/videos/YYYY-MM-DD/
   h. Rename file using prompt keyword + index
   i. Repeat for next prompt

## Image-to-Video Workflow
Sora supports using a reference image as the first frame:
1. Place reference image in /marketing/reference/
2. Ensure image matches target resolution (e.g. 1080x1920 for portrait)
3. Include input_reference parameter in API call with the image file
4. Reference image will be used as the first frame of the generated video

## Rules
- Always use sora-2-pro for final marketing assets; use sora-2 for drafts/iteration
- Always poll for completion — never assume a video is done based on time
- Save all outputs to /marketing/videos/YYYY-MM-DD/ or /marketing/images/YYYY-MM-DD/
- Always update SESSION-RESUME.md after each generation
- Download URLs expire after 1 hour — download immediately on completion
- Maximum 2 characters per video
- Extensions allow up to 6 iterations (120 seconds total)
- Content must be suitable for all audiences (Sora restriction)
- No copyrighted characters or music in prompts

## File Organization
```
marketing/
├── CLAUDE.md              # This file — workflow rules
├── SESSION-RESUME.md      # Crash recovery / progress tracking
├── README.md              # Setup instructions
├── prompts/               # Prompt libraries by campaign
│   ├── app-demos.md
│   ├── social-media.md
│   ├── testimonials.md
│   └── brand-story.md
├── reference/             # Reference images for image-to-video
├── images/                # Generated stills & thumbnails
│   └── YYYY-MM-DD/
├── videos/                # Generated video files
│   └── YYYY-MM-DD/
├── output/                # Final edited/compiled assets
└── scripts/               # Automation scripts
    └── generate-video.ts  # Sora API helper
```
