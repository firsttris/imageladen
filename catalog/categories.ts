import type { Category } from "../shared/catalog.ts";

/**
 * Maps the main categories of the Desktop Menu Specification (from AppImageHub's .desktop files) and GitHub
 * topics to the catalog's fixed categories (PLAN.md, "Catalog build", steps 2 and 3).
 */

const DESKTOP: Record<string, Category> = {
  AudioVideo: "multimedia",
  Audio: "multimedia",
  Video: "multimedia",
  Development: "development",
  Education: "science-education",
  Science: "science-education",
  Game: "games",
  Graphics: "graphics",
  Network: "internet",
  Office: "office",
  Settings: "system",
  System: "system",
  Utility: "utilities",
};

/** The first main category in the order the .desktop file lists them */
export const categoryFromDesktop = (categories: string[]): Category | undefined =>
  categories.map((name) => DESKTOP[name]).find((category) => category !== undefined);

/** Topic to category, checked in this order; the first topic list that hits wins */
const TOPICS: [Category, string[]][] = [
  [
    "ai",
    [
      "ai",
      "llm",
      "llms",
      "machine-learning",
      "deep-learning",
      "chatgpt",
      "openai",
      "ollama",
      "gpt",
      "stable-diffusion",
      "artificial-intelligence",
      "local-llm",
      "llama",
      "generative-ai",
      "rag",
    ],
  ],
  [
    "games",
    [
      "game",
      "games",
      "gaming",
      "emulator",
      "emulation",
      "game-engine",
      "retro-gaming",
      "minecraft",
      "steam",
      "game-launcher",
    ],
  ],
  [
    "development",
    [
      "ide",
      "editor",
      "code-editor",
      "developer-tools",
      "devtools",
      "api-client",
      "git",
      "programming",
      "compiler",
      "debugger",
      "database",
      "terminal",
      "rest-client",
      "graphql",
    ],
  ],
  [
    "multimedia",
    [
      "music",
      "audio",
      "video",
      "media-player",
      "music-player",
      "video-player",
      "podcast",
      "streaming",
      "video-editor",
      "audio-player",
      "youtube",
      "spotify",
      "radio",
    ],
  ],
  [
    "graphics",
    [
      "graphics",
      "image-editor",
      "drawing",
      "painting",
      "3d",
      "cad",
      "photo",
      "photography",
      "pixel-art",
      "svg",
      "design",
      "image-viewer",
      "blender",
      "3d-printing",
    ],
  ],
  [
    "office",
    [
      "office",
      "notes",
      "note-taking",
      "markdown",
      "pdf",
      "productivity",
      "spreadsheet",
      "calendar",
      "todo",
      "writing",
      "ebook",
      "documents",
      "knowledge-base",
    ],
  ],
  [
    "internet",
    [
      "browser",
      "web-browser",
      "chat",
      "messenger",
      "email",
      "email-client",
      "torrent",
      "bittorrent",
      "download-manager",
      "matrix",
      "discord",
      "telegram",
      "whatsapp",
      "rss",
      "social-network",
      "vpn",
      "p2p",
    ],
  ],
  [
    "science-education",
    [
      "education",
      "science",
      "math",
      "mathematics",
      "astronomy",
      "chemistry",
      "physics",
      "learning",
      "biology",
      "electronics",
      "simulation",
    ],
  ],
  [
    "system",
    [
      "system",
      "system-monitor",
      "linux",
      "backup",
      "disk",
      "file-manager",
      "monitoring",
      "hardware",
      "driver",
      "partition",
      "security",
      "password-manager",
    ],
  ],
  [
    "utilities",
    [
      "utility",
      "utilities",
      "tool",
      "tools",
      "clipboard",
      "screenshot",
      "launcher",
      "converter",
      "cli",
      "desktop-app",
      "productivity-tool",
    ],
  ],
];

export const categoryFromTopics = (topics: string[]): Category | undefined => {
  const set = new Set(topics.map((topic) => topic.toLowerCase()));
  return TOPICS.find(([, names]) => names.some((name) => set.has(name)))?.[0];
};

/**
 * AppImageHub's category first, then the topics, else "other". AI tools are taken from the topics even when
 * AppImageHub knows the app, because the Desktop Menu Specification has no category for them.
 */
export function categorize(desktop: string[], topics: string[]): Category {
  const fromTopics = categoryFromTopics(topics);
  if (fromTopics === "ai") return "ai";
  return categoryFromDesktop(desktop) ?? fromTopics ?? "other";
}
