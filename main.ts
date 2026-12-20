import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

fs.mkdirSync(outputDir, { recursive: true });

const gameSrc = path.join(__dirname, 'game');
const gameDest = path.join(outputDir, 'game');
if (fs.existsSync(gameSrc)) {
  fs.cpSync(gameSrc, gameDest, { recursive: true });
}

const screenshotsSrc = path.join(__dirname, 'screenshots');
const screenshotsDest = path.join(outputDir, 'screenshots');
if (fs.existsSync(screenshotsSrc)) {
  fs.cpSync(screenshotsSrc, screenshotsDest, { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossierData = buildDossier(outputDir, caps);
if (dossierData) {
  fs.writeFileSync(path.join(outputDir, 'dossier.json'), dossierData);
}
