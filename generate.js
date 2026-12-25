#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// const REPO_ZIP_URL = 'https://github.com/nvigneux/Helldivers-2-Stratagems-icons-svg/archive/refs/heads/master.zip'; // upstream, slow to merge PRs
const REPO_ZIP_URL = 'https://github.com/k33bs/Helldivers-2-Stratagems-icons-svg/archive/refs/heads/master.zip';
const DEFAULT_ICON_SIZE = 126;

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  let size = DEFAULT_ICON_SIZE;
  let optimize = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--size' || args[i] === '-s') {
      size = parseInt(args[i + 1], 10);
      if (isNaN(size) || size < 16 || size > 1024) {
        console.error('Invalid size. Must be between 16 and 1024.');
        process.exit(1);
      }
      i++;
    } else if (args[i] === '--optimize' || args[i] === '-o') {
      optimize = true;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: node generate.js [options]

Options:
  -s, --size <px>   Icon size in pixels (default: ${DEFAULT_ICON_SIZE})
  -o, --optimize    Optimize PNGs with optipng (requires optipng installed)
  -h, --help        Show this help message

Example:
  node generate.js --size 64 --optimize
`);
      process.exit(0);
    }
  }

  return { size, optimize };
}

const { size: ICON_SIZE, optimize: OPTIMIZE } = parseArgs();

// Folders to skip (not actual stratagems)
const SKIP_FOLDERS = [
  '_Experimental Stratagems',
  '.git',
  'node_modules'
];

// Map SVG folder names to department names (keep warbond names as-is)
const DEPT_MAP = {
  'General Stratagems': 'Common',
  'Patriotic Administration Center': 'Patriotic Administration Center',
  'Orbital Cannons': 'Orbital Cannons',
  'Hangar': 'Hangar',
  'Bridge': 'Bridge',
  'Engineering Bay': 'Engineering Bay',
  'Robotics Workshop': 'Robotics Workshop',
  // Warbond folders keep their names
  'Chemical Agents': 'Chemical Agents',
  'Urban Legends': 'Urban Legends',
  'Servants of Freedom': 'Servants of Freedom',
  'Borderline Justice': 'Borderline Justice',
  'Masters of Ceremony': 'Masters of Ceremony',
  'Force of Law': 'Force of Law',
  'Control Group': 'Control Group',
  'Dust Devils': 'Dust Devils',
  'Python Commandos': 'Python Commandos',
  'Redacted Regiment': 'Redacted Regiment',
  'Siege Breakers': 'Siege Breakers'
};

// Map SVG filename (without extension) -> HellPad stratagem name
// Only add entries where names don't match
const NAME_MAP = {
  // General Stratagems (Common/Objectives)
  'Orbital Illumination Flare': 'Illumination Flare',
  'Seismic Probe': 'SE-45 Seismic Probe',

  // Patriotic Administration Center
  'Machine Gun': 'MG-43 Machine Gun',
  'Anti-Materiel Rifle': 'APW-1 Anti-Materiel Rifle',
  'Stalwart': 'M-105 Stalwart',
  'Expendable Anti-Tank': 'EAT-17 Expendable Anti-Tank',
  'Recoilless Rifle': 'GR-8 Recoilless Rifle',
  'Flamethrower': 'FLAM-40 Flamethrower',
  'Autocannon': 'AC-8 Autocannon',
  'Heavy Machine Gun': 'MG-206 Heavy Machine Gun',
  'Airburst Rocket Launcher': 'RL-77 Airburst Rocket Launcher',
  'Commando': 'MLS-4X Commando',
  'Railgun': 'RS-422 Railgun',
  'Spear': 'FAF-14 Spear',
  'Speargun': 'S-11 Speargun',

  // Engineering Bay
  'Anti-Personnel Minefield': 'MD-6 Anti-Personnel Minefield',
  'Supply Pack': 'B-1 Supply Pack',
  'Grenade Launcher': 'GL-21 Grenade Launcher',
  'Laser Cannon': 'LAS-98 Laser Cannon',
  'Incendiary Mines': 'MD-I4 Incendiary Mines',
  'Ballistic Shield Backpack': 'SH-20 Ballistic Shield Backpack',
  'Arc Thrower': 'ARC-3 Arc Thrower',
  'Anti-Tank Mines': 'MD-17 Anti-Tank Mines',
  'Quasar Cannon': 'LAS-99 Quasar Cannon',
  'Shield Generator Pack': 'SH-32 Shield Generator Pack',
  'Gas Mine': 'MD-8 Gas Mines',
  'Guard Dog Rover': 'AX/LAS-5 Guard Dog Rover',

  // Bridge
  'HMG Emplacement': 'E/MG-101 HMG Emplacement',
  'Shield Generator Relay': 'FX-12 Shield Generator Relay',
  'Tesla Tower': 'A/ARC-3 Tesla Tower',
  'Grenadier Battlement': 'E/GL-21 Grenadier Battlement',

  // Robotics Workshop
  'Machine Gun Sentry': 'A/MG-43 Machine Gun Sentry',
  'Gatling Sentry': 'A/G-16 Gatling Sentry',
  'Mortar Sentry': 'A/M-12 Mortar Sentry',
  'Autocannon Sentry': 'A/AC-8 Autocannon Sentry',
  'EMS Mortar Sentry': 'A/M-23 EMS Mortar Sentry',
  'Rocket Sentry': 'AX/MLS-4X Rocket Sentry',
  'Guard Dog': 'AX/AR-23 Guard Dog',
  'Patriot Exosuit': 'EXO-45 Patriot Exosuit',
  'Emancipator Exosuit': 'EXO-49 Emancipator Exosuit',

  // Warbonds
  'Sterilizer': 'TX-41 Sterilizer',
  'Directional Shield': 'SH-51 Directional Shield',
  'Anti-Tank Emplacement': 'E/AT-12 Anti-Tank Emplacement',
  'Flame Sentry': 'A/FLAM-40 Flame Sentry',
  'Hellbomb Portable': 'B-100 Portable Hellbomb',
  'Hover Pack': 'LIFT-860 Hover Pack',
  'One True Flag': 'CQC-1 One True Flag',
  'Guard Dog K-9': 'AX/ARC-3 Guard Dog K-9',
  'Laser Sentry': 'A/LAS-98 Laser Sentry',
  'Warp Pack': 'LIFT-182 Warp Pack',
  'Epoch': 'PLAS-45 Epoch',
  'Solo Silo': 'MS-11 Solo Silo',
  'Expendable Napalm': 'EAT-700 Expendable Napalm',
  'Guard Dog Breath': 'AX/TX-13 Guard Dog Dog Breath',
  'Maxigun': 'M-1000 Maxigun',
  'Guard Dog Hot Dog': 'AX/FLAM-75 Guard Dog Hot Dog',
  'Defoliation Tool': 'CQC-9 Defoliation Tool',

  // Redacted Regiment
  'C4 Pack': 'B-MD C4 Pack',

  // Siege Breakers
  'CQC-20': 'CQC-20 Breaching Hammer',
  'EAT-411': 'EAT-411 Leveller',
  'GL-28': 'GL-28 Belt-Fed Grenade Launcher',
  'Bastion MK XVI': 'TD-220 Bastion MK XVI',

  // Hangar
  'Fast Recon Vehicle': 'M-102 Fast Recon Vehicle',
  'Supply FRV': 'M-103 Supply FRV',
  'Incinerator FRV': 'M-104 Incinerator FRV',
  'Eagle 110MM Rocket Pods': 'Eagle 110mm Rocket Pods',
  'Eagle 500KG Bomb': 'Eagle 500kg Bomb',

  // Orbital Cannons (case normalization)
  'Orbital 120MM HE Barrage': 'Orbital 120mm HE Barrage',
  'Orbital 380MM HE Barrage': 'Orbital 380mm HE Barrage',

  // Recent additions (SVG filenames TBD - update if upstream uses different names)
  'Breakthrough Exosuit': 'EXO-55 Breakthrough Exosuit',
  'Lumberer Exosuit': 'EXO-51 Lumberer Exosuit',
  'Bullet Storm': 'MGX-42 Bullet Storm',
  'Cremator': 'B/FLAM-80 Cremator',
  'Gas Mortar Sentry': 'A/GM-17 Gas Mortar Sentry',

  // Desert Legionnaires
  'Shield Piercer': 'DI-2 Shield Piercer',
  'Stone Burner': 'BOM-30 Stone Burner',

  // Hangar (Buzzard)
  'Buzzard Mini Nuke Strike': 'Buzzard Mini-Nuke Strike'
};

// Stratagems that share icons with others (name -> icon source name)
const SHARED_ICONS = {
  'SSSD Delivery': 'Upload Data'
};

// Objective stratagems (from General Stratagems folder but dept should be Objectives)
const OBJECTIVE_STRATAGEMS = [
  'SSSD Delivery',
  'Prospecting Drill',
  'Super Earth Flag',
  'Hellbomb',
  'Upload Data',
  'SE-45 Seismic Probe',
  'Illumination Flare',
  'SEAF Artillery',
  'Dark Fluid Vessel',
  'Tectonic Drill',
  'Hive Breaker Drill',
  'Cargo Container'
];

// Common stratagems (from General Stratagems or Hangar)
const COMMON_STRATAGEMS = [
  'Reinforce',
  'SOS Beacon',
  'Resupply',
  'Eagle Rearm',
  'Buzzard Rearm'
];

function toKebabCase(str) {
  return str
    .toLowerCase()
    .replace(/[^\w\s-]/g, '') // Remove special chars except spaces and hyphens
    .replace(/\s+/g, '-')     // Replace spaces with hyphens
    .replace(/-+/g, '-')      // Collapse multiple hyphens
    .replace(/^-|-$/g, '');   // Trim hyphens from ends
}

// Infer category from stratagem name (matches in-game grouping)
// Categories: Offensive (red), Supply (blue), Defense (green), Common
function inferCategory(name, dept) {
  // Common/Objectives stay as-is
  if (dept === 'Common' || dept === 'Objectives') {
    return dept === 'Common' ? 'Common' : 'Objectives';
  }

  // Offensive - Orbital, Eagle and Buzzard strikes
  if (name.startsWith('Orbital ') || name.startsWith('Eagle ') || name.startsWith('Buzzard ')) {
    return 'Offensive';
  }

  // Defense patterns - sentries, emplacements, mines
  if (
    name.startsWith('A/') ||           // Sentries (A/MG-43, A/AC-8, etc.)
    name.startsWith('E/') ||           // Emplacements (E/MG-101, E/AT-12)
    name.startsWith('MD-') ||          // Mines
    name.startsWith('FX-') ||          // Shield Generator Relay
    name.includes('Tesla Tower') ||
    name.includes('Rocket Sentry')     // AX/MLS-4X Rocket Sentry is defense (not other AX/ guard dogs)
  ) {
    return 'Defense';
  }

  // Everything else is Supply (weapons, backpacks, guard dogs, exosuits, etc.)
  return 'Supply';
}

// Category sort order
const CATEGORY_ORDER = ['Common', 'Objectives', 'Offensive', 'Supply', 'Defense'];

function checkRsvgConvert() {
  try {
    execSync('rsvg-convert --version', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function checkZopflipng() {
  try {
    execSync('zopflipng --help', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function optimizePng(pngPath) {
  try {
    execSync(`zopflipng -y "${pngPath}" "${pngPath}"`, { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

async function downloadZip(url, destPath) {
  console.log(`Downloading ${url}...`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download: ${response.status}`);
  const buffer = await response.arrayBuffer();
  fs.writeFileSync(destPath, Buffer.from(buffer));
  console.log(`Downloaded to ${destPath}`);
}

function extractZip(zipPath, destDir) {
  console.log(`Extracting ${zipPath}...`);
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(destDir, true);
  console.log(`Extracted to ${destDir}`);
}

function convertSvgToPng(svgPath, pngPath, size) {
  try {
    execSync(`rsvg-convert -w ${size} -h ${size} "${svgPath}" -o "${pngPath}"`, {
      stdio: 'pipe'
    });
    return true;
  } catch (error) {
    console.error(`Failed to convert ${svgPath}: ${error.message}`);
    return false;
  }
}

function loadSequences() {
  const sequencesPath = path.join(__dirname, 'sequences.json');
  if (!fs.existsSync(sequencesPath)) {
    console.warn('Warning: sequences.json not found. Stratagems will have empty sequences.');
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(sequencesPath, 'utf8'));
  } catch (err) {
    console.warn(`Warning: Failed to parse sequences.json: ${err.message}`);
    return {};
  }
}

function loadAliases() {
  const aliasesPath = path.join(__dirname, 'aliases.json');
  if (!fs.existsSync(aliasesPath)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(aliasesPath, 'utf8'));
  } catch (err) {
    console.warn(`Warning: Failed to parse aliases.json: ${err.message}`);
    return {};
  }
}

async function main() {
  // Check for rsvg-convert
  if (!checkRsvgConvert()) {
    console.error('Error: rsvg-convert is not installed.');
    console.error('Install it with: brew install librsvg (macOS) or apt install librsvg2-bin (Linux)');
    process.exit(1);
  }

  // Check for zopflipng if optimization requested
  const canOptimize = OPTIMIZE && checkZopflipng();
  if (OPTIMIZE && !canOptimize) {
    console.warn('Warning: --optimize requested but zopflipng is not installed.');
    console.warn('Install it with: brew install zopfli (macOS) or apt install zopfli (Linux)');
    console.warn('Continuing without optimization...\n');
  }

  const workDir = __dirname;
  const tempDir = path.join(workDir, 'temp');
  const outputDir = path.join(workDir, 'output');
  const iconsDir = path.join(outputDir, 'icons');
  const zipPath = path.join(tempDir, 'svgs.zip');

  // Clean up and create directories
  if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true });
  if (fs.existsSync(outputDir)) fs.rmSync(outputDir, { recursive: true });
  fs.mkdirSync(tempDir, { recursive: true });
  fs.mkdirSync(iconsDir, { recursive: true });

  // Download and extract
  await downloadZip(REPO_ZIP_URL, zipPath);
  extractZip(zipPath, tempDir);

  // Find extracted folder (ignore __MACOSX and hidden folders)
  const extractedFolders = fs.readdirSync(tempDir).filter(f =>
    fs.statSync(path.join(tempDir, f)).isDirectory() &&
    !f.startsWith('.') &&
    !f.startsWith('__')
  );
  if (extractedFolders.length === 0) {
    throw new Error('No extracted folder found');
  }
  const svgRootDir = path.join(tempDir, extractedFolders[0]);
  console.log(`SVG root: ${svgRootDir}`);

  // Load sequences from local sequences.json
  const sequences = loadSequences();
  console.log(`Loaded ${Object.keys(sequences).length} sequences from sequences.json`);

  // Load aliases (short names, speak text) from aliases.json
  const aliases = loadAliases();
  console.log(`Loaded ${Object.keys(aliases).length} aliases from aliases.json`);

  // Scan for SVGs
  const stratagems = [];
  const folders = fs.readdirSync(svgRootDir).filter(f => {
    const fullPath = path.join(svgRootDir, f);
    return fs.statSync(fullPath).isDirectory() && !SKIP_FOLDERS.includes(f);
  });

  console.log(`\nProcessing ${folders.length} folders...`);

  for (const folder of folders) {
    const folderPath = path.join(svgRootDir, folder);
    const svgFiles = fs.readdirSync(folderPath).filter(f => f.endsWith('.svg'));

    console.log(`\n[${folder}] - ${svgFiles.length} SVGs`);

    for (const svgFile of svgFiles) {
      const svgPath = path.join(folderPath, svgFile);
      const baseName = path.basename(svgFile, '.svg');

      // Map SVG name to HellPad name
      const hellpadName = NAME_MAP[baseName] || baseName;

      // Determine department
      let dept = DEPT_MAP[folder] || folder;
      if (OBJECTIVE_STRATAGEMS.includes(hellpadName)) {
        dept = 'Objectives';
      } else if (COMMON_STRATAGEMS.includes(hellpadName)) {
        dept = 'Common';
      }

      // Generate kebab-case filename
      const iconFileName = toKebabCase(hellpadName) + '.png';
      const pngPath = path.join(iconsDir, iconFileName);

      // Convert SVG to PNG
      const success = convertSvgToPng(svgPath, pngPath, ICON_SIZE);
      if (!success) continue;

      // Get sequence from sequences.json
      const sequence = sequences[hellpadName] || [];
      const category = inferCategory(hellpadName, dept);
      const alias = aliases[hellpadName] || {};

      const stratagem = {
        name: hellpadName,
        short: alias.short || hellpadName,
        sequence: sequence,
        category: category,
        dept: dept,
        icon: iconFileName
      };
      if (alias.speak) stratagem.speak = alias.speak;

      stratagems.push(stratagem);

      console.log(`  ${baseName} -> ${iconFileName} (${category})`);
    }
  }

  // Add stratagems that share icons with others (create physical duplicate)
  for (const [name, sourceName] of Object.entries(SHARED_ICONS)) {
    const sourceStratagem = stratagems.find(s => s.name === sourceName);
    if (sourceStratagem) {
      let dept = 'Objectives';
      if (OBJECTIVE_STRATAGEMS.includes(name)) dept = 'Objectives';
      else if (COMMON_STRATAGEMS.includes(name)) dept = 'Common';

      // Create unique icon filename for this stratagem
      const iconFileName = toKebabCase(name) + '.png';
      const sourcePath = path.join(iconsDir, sourceStratagem.icon);
      const destPath = path.join(iconsDir, iconFileName);

      // Copy the source icon to create a physical duplicate
      fs.copyFileSync(sourcePath, destPath);

      const category = inferCategory(name, dept);
      const alias = aliases[name] || {};
      const stratagem = {
        name: name,
        short: alias.short || name,
        sequence: sequences[name] || [],
        category: category,
        dept: dept,
        icon: iconFileName
      };
      if (alias.speak) stratagem.speak = alias.speak;

      stratagems.push(stratagem);
      console.log(`  ${name} -> ${iconFileName} (${category}, copied from ${sourceName})`);
    } else {
      console.warn(`  WARNING: Source icon "${sourceName}" not found for "${name}"`);
    }
  }

  // Sort by category order, then by name within category
  stratagems.sort((a, b) => {
    const catA = CATEGORY_ORDER.indexOf(a.category);
    const catB = CATEGORY_ORDER.indexOf(b.category);
    if (catA !== catB) return catA - catB;
    return a.name.localeCompare(b.name);
  });

  // Optimize PNGs if requested
  if (canOptimize) {
    console.log('\nOptimizing PNGs...');
    const pngFiles = fs.readdirSync(iconsDir).filter(f => f.endsWith('.png'));
    let optimized = 0;
    for (const file of pngFiles) {
      if (optimizePng(path.join(iconsDir, file))) {
        optimized++;
      }
    }
    console.log(`Optimized ${optimized}/${pngFiles.length} PNGs`);
  }

  // Write JSON with sequences on single lines
  const jsonPath = path.join(outputDir, 'stratagems.json');
  const jsonContent = JSON.stringify(stratagems, null, 2)
    .replace(/"sequence": \[\n\s+([^\]]+)\]/g, (match, inner) => {
      const items = inner.match(/"[WASD]"/g);
      return `"sequence": [${items ? items.join(', ') : ''}]`;
    });
  fs.writeFileSync(jsonPath, jsonContent);

  console.log(`\n========================================`);
  console.log(`Generated ${stratagems.length} stratagem icons`);
  console.log(`Output: ${outputDir}`);
  console.log(`  - icons/     (${stratagems.length} PNGs @ ${ICON_SIZE}px)`);
  console.log(`  - stratagems.json`);

  // Check for missing sequences
  const missingSequences = stratagems.filter(s => s.sequence.length === 0);
  if (missingSequences.length > 0) {
    console.log(`\nWARNING: ${missingSequences.length} stratagems missing sequences:`);
    for (const s of missingSequences) {
      console.log(`  - ${s.name}`);
    }
  }

  // Clean up temp
  fs.rmSync(tempDir, { recursive: true });
  console.log('\nCleaned up temp files.');
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
