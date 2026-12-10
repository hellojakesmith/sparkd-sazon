import * as fs from "fs";

export interface SessionEntry {
  index: number;
  persona: string;
  prompt: string;
  videoStatus: string;
  imageStatus: string;
  copyStatus: string;
  videoFile: string;
  imageFile: string;
}

/**
 * Write the SESSION-RESUME.md with current progress.
 */
export function writeSession(
  entries: SessionEntry[],
  nextIndex: number,
  lastState: string
): void {
  const rows = entries
    .map(
      (e) =>
        `| ${e.index} | ${e.persona} | ${e.prompt.slice(0, 40)}... | ${e.videoStatus} | ${e.imageStatus} | ${e.copyStatus} | ${e.videoFile || "—"} |`
    )
    .join("\n");

  const content = `# Session Resume — Nutra Vida Marketing

## Progress

| # | Persona | Prompt | Video | Image | Copy | File |
|---|---------|--------|-------|-------|------|------|
${rows}

## Next: #${nextIndex}
## Last known state: ${lastState}
## Updated: ${new Date().toISOString()}
`;

  fs.writeFileSync("SESSION-RESUME.md", content);
}

/**
 * Append a single entry to the session.
 */
export function appendSessionEntry(entry: SessionEntry): void {
  let content = "";
  if (fs.existsSync("SESSION-RESUME.md")) {
    content = fs.readFileSync("SESSION-RESUME.md", "utf-8");
  }

  const row = `| ${entry.index} | ${entry.persona} | ${entry.prompt.slice(0, 40)}... | ${entry.videoStatus} | ${entry.imageStatus} | ${entry.copyStatus} | ${entry.videoFile || "—"} |`;

  // Insert before the "## Next" line
  if (content.includes("## Next:")) {
    content = content.replace(
      /## Next:.*/,
      `${row}\n\n## Next: #${entry.index + 1}`
    );
    content = content.replace(
      /## Last known state:.*/,
      `## Last known state: Generated ${entry.persona} #${entry.index}`
    );
    content = content.replace(
      /## Updated:.*/,
      `## Updated: ${new Date().toISOString()}`
    );
  }

  fs.writeFileSync("SESSION-RESUME.md", content);
}
