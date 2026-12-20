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

/** Words in the description, checked in this order; the last resort before "other" */
const WORDS: [Category, RegExp][] = [
  [
    "ai",
    /\b(ai|llms?|chatgpt|gpt|ollama|machine learning|neural|large language models?|stable diffusion|whisper)\b/i,
  ],
  ["games", /\b(games?|gaming|emulators?|rpg|arcade|puzzle|shooter|strategy|platformer|minecraft|steam)\b/i],
  [
    "development",
    /\b(ide|code editor|developers?|programming|debugger|compiler|git|api|sdk|database|sql|terminal emulator|devtools?)\b/i,
  ],
  [
    "multimedia",
    /\b(music|audio|video|media player|player|podcasts?|streaming|radio|sound|dj|daw|mp3|youtube|spotify|subtitles?)\b/i,
  ],
  [
    "graphics",
    /\b(image|images|photo|photos|drawing|paint|painting|3d|cad|svg|pixel|graphics|design|icons?|wallpapers?|screenshots?)\b/i,
  ],
  [
    "office",
    /\b(notes?|markdown|pdf|office|spreadsheet|documents?|e-?books?|writing|calendar|to-?do|tasks?|productivity|diary)\b/i,
  ],
  [
    "internet",
    /\b(browser|chat|messenger|e-?mail|torrent|download manager|discord|telegram|whatsapp|matrix|mastodon|rss|vpn|web|social|client for|irc|ftp|ssh)\b/i,
  ],
  [
    "science-education",
    /\b(education|learning|science|math|mathematics|astronomy|chemistry|physics|electronics|circuits?|simulat\w+)\b/i,
  ],
  [
    "system",
    /\b(system|monitor|backup|disk|partition|drivers?|kernel|hardware|file manager|password|encryption|firewall|benchmark)\b/i,
  ],
  ["utilities", /\b(tool|utility|clipboard|launcher|converter|timer|clock|keyboard|manager|desktop app)\b/i],
];

export const categoryFromSummary = (summary: string): Category | undefined =>
  WORDS.find(([, pattern]) => pattern.test(summary))?.[0];

/**
 * AppImageHub's category first, then the topics, then words in the description, else "other". AI tools are
 * taken from the topics even when AppImageHub knows the app, because the Desktop Menu Specification has no
 * category for them.
 */
export function categorize(desktop: string[], topics: string[], summary = ""): Category {
  const fromTopics = categoryFromTopics(topics);
  if (fromTopics === "ai") return "ai";
  return categoryFromDesktop(desktop) ?? fromTopics ?? categoryFromSummary(summary) ?? "other";
}
