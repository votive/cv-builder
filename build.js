import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import Handlebars from 'handlebars';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Args
// ---------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2);
  const get = (flag) => {
    const idx = args.indexOf(flag);
    return idx !== -1 ? args[idx + 1] : null;
  };

  const format = get('--format') ?? 'all';
  if (!['html', 'pdf', 'all'].includes(format)) {
    console.error(`Unknown format "${format}". Use html, pdf, or all.`);
    process.exit(1);
  }

  const themePath = get('--theme')
    ? resolve(process.cwd(), get('--theme'))
    : resolve(__dirname, 'data/theme.json');

  const templatePath = get('--template')
    ? resolve(process.cwd(), get('--template'))
    : resolve(__dirname, 'templates/cv.hbs');

  return { format, themePath, templatePath };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function loadAndValidate() {
  const schemaPath = resolve(__dirname, 'data/schema.json');
  const cvPath     = resolve(__dirname, 'data/cv.json');

  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const cv     = JSON.parse(readFileSync(cvPath, 'utf8'));

  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);
  const validate = ajv.compile(schema);

  if (!validate(cv)) {
    console.error('CV validation failed:');
    for (const err of validate.errors) {
      console.error(`  ${err.instancePath || '(root)'} — ${err.message}`);
    }
    process.exit(1);
  }

  return cv;
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------

const THEME_DEFAULTS = {
  fontFamily:   "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  fontUrl:      '',
  baseFontSize: '14px',
  lineHeight:   '1.6',
  pageWidth:    '800px',
  pagePadding:  '40px 48px',
  accentColor:  '#2c5282',
  textColor:    '#1a1a1a',
  bodyColor:    '#2d3748',
  mutedColor:   '#718096',
  subtleColor:  '#4a5568',
  borderColor:  '#e2e8f0',
  chipBg:       '#edf2f7',
  chipColor:    '#2d3748',
  roleColor:    '#2c5282',
  roleSize:     '1em',
  summarySize:  '0.9em',
  headingSize:  '1.1em',
  nameSize:     '2.2em',
  contactSize:  '1em',
};

function loadTheme(themePath) {
  let overrides = {};
  try {
    overrides = JSON.parse(readFileSync(themePath, 'utf8'));
  } catch (e) {
    console.error(`Could not load theme file: ${themePath}`);
    process.exit(1);
  }
  const theme = { ...THEME_DEFAULTS, ...overrides };
  console.log(`Theme loaded ← ${themePath}`);
  return theme;
}

function themeToCSS(t) {
  return `
    --font-family:   ${t.fontFamily};
    --base-font-size: ${t.baseFontSize};
    --line-height:   ${t.lineHeight};
    --page-width:    ${t.pageWidth};
    --page-padding:  ${t.pagePadding};
    --accent:        ${t.accentColor};
    --text:          ${t.textColor};
    --body:          ${t.bodyColor};
    --muted:         ${t.mutedColor};
    --subtle:        ${t.subtleColor};
    --border:        ${t.borderColor};
    --chip-bg:       ${t.chipBg};
    --chip-color:    ${t.chipColor};
    --role-color:    ${t.roleColor};
    --role-size:     ${t.roleSize};
    --summary-size:  ${t.summarySize};
    --heading-size:  ${t.headingSize};
    --name-size:     ${t.nameSize};
    --contact-size:  ${t.contactSize};`.trim();
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function formatDate(yyyyMM) {
  const [year, month] = yyyyMM.split('-');
  return `${MONTHS[parseInt(month, 10) - 1]} ${year}`;
}

function dateRange(entry) {
  const start = formatDate(entry.startDate);
  const end   = entry.current ? 'Present' : (entry.endDate ? formatDate(entry.endDate) : '');
  return end ? `${start} – ${end}` : start;
}

// ---------------------------------------------------------------------------
// Handlebars helpers
// ---------------------------------------------------------------------------

Handlebars.registerHelper('formatDate', (yyyyMM) => formatDate(yyyyMM));
Handlebars.registerHelper('dateRange',  (entry)  => dateRange(entry));
Handlebars.registerHelper('hasContent', (arr)    => Array.isArray(arr) && arr.length > 0);

// ---------------------------------------------------------------------------
// Template renderer
// ---------------------------------------------------------------------------

function renderTemplate(cv, theme, templatePath) {
  const source   = readFileSync(templatePath, 'utf8');
  const template = Handlebars.compile(source);
  const themeCSS   = themeToCSS(theme);
  const fontImport = theme.fontUrl
    ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n  <link rel="stylesheet" href="${theme.fontUrl}">`
    : '';
  return template({ cv, themeCSS, fontImport });
}

// ---------------------------------------------------------------------------
// Write outputs
// ---------------------------------------------------------------------------

function writeHTML(html) {
  mkdirSync(resolve(__dirname, 'output'), { recursive: true });
  const outPath = resolve(__dirname, 'output/cv.html');
  writeFileSync(outPath, html, 'utf8');
  console.log(`HTML written → ${outPath}`);
  return outPath;
}

async function writePDF(htmlPath) {
  const { default: puppeteer } = await import('puppeteer');
  const outPath = resolve(__dirname, 'output/cv.pdf');
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.emulateMediaType('screen');
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle0' });
    await page.addStyleTag({ content: '.page { padding: 0; }' });
    await page.pdf({
      path: outPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' }
    });
    console.log(`PDF written → ${outPath}`);
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const { format, themePath, templatePath } = parseArgs();
  const cv    = loadAndValidate();
  const theme = loadTheme(themePath);
  const html  = renderTemplate(cv, theme, templatePath);
  const htmlPath = writeHTML(html);

  if (format === 'pdf' || format === 'all') {
    await writePDF(htmlPath);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
