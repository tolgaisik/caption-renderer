import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(scriptDir, "..");
const sourceDir = join(
  projectRoot,
  "node_modules",
  "@ffmpeg",
  "core",
  "dist",
  "umd",
);
const targetDir = join(projectRoot, "public", "ffmpeg");

const files = ["ffmpeg-core.js", "ffmpeg-core.wasm"];

await mkdir(targetDir, { recursive: true });

for (const file of files) {
  const source = join(sourceDir, file);
  const target = join(targetDir, file);
  try {
    await copyFile(source, target);
    console.log(`copied ${file} -> public/ffmpeg/${file}`);
  } catch (error) {
    console.error(
      `Could not copy ${file} from ${source}. Install @ffmpeg/core first (npm install).`,
    );
    throw error;
  }
}
