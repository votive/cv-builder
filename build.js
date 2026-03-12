import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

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

  return { format, themePath };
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
// HTML renderers
// ---------------------------------------------------------------------------

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSkills(skills) {
  return skills.map(group => `
    <div class="skill-row">
      <span class="skill-category">${esc(group.category)}</span>
      <span class="skill-chips">
        ${group.items.map(item => `<span class="chip">${esc(item)}</span>`).join('')}
      </span>
    </div>`).join('\n');
}

function renderProject(project) {
  const highlights = project.highlights.length
    ? `<ul>${project.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`
    : '';
  return `
    <div class="project">
      <div class="project-name">${esc(project.name)}</div>
      <p class="project-desc">${esc(project.description)}</p>
      ${highlights}
    </div>`;
}

function renderExperience(experience) {
  return experience.map(entry => {
    const hasCompany = entry.company && entry.company.trim();
    const titleLine  = hasCompany
      ? `<span class="role-title">${esc(entry.title)}<span class="role-sep">, </span>${esc(entry.company)}</span>`
      : `<span class="role-title">${esc(entry.title)}</span>`;
    const meta = [dateRange(entry), entry.location].filter(Boolean).join(' &nbsp;·&nbsp; ');
    const highlights = entry.highlights && entry.highlights.length
      ? `<ul>${entry.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`
      : '';
    const projects = entry.projects && entry.projects.length
      ? `<div class="projects-section"><h4>Key Projects</h4>${entry.projects.map(renderProject).join('')}</div>`
      : '';

    return `
    <div class="experience-entry">
      <div class="entry-header">
        <div class="entry-title">${titleLine}</div>
        <div class="entry-meta">${meta}</div>
      </div>
      ${entry.summary ? `<p class="entry-summary">${esc(entry.summary)}</p>` : ''}
      ${entry.summary && (highlights || projects) ? `<hr class="entry-rule">` : ''}
      ${highlights}
      ${projects}
    </div>`;
  }).join('\n');
}

function renderEducation(education) {
  return education.map(entry => `
    <div class="education-entry">
      <div class="entry-header">
        <div class="entry-title">
          <span class="role-title">${esc(entry.qualification)}</span>
        </div>
        <div class="entry-meta">${entry.startYear} – ${entry.endYear}</div>
      </div>
      <div class="edu-institution">${esc(entry.institution)}</div>
      ${entry.description ? `<p>${esc(entry.description)}</p>` : ''}
    </div>`).join('\n');
}

function renderInterests(interests) {
  return `<ul>${interests.map(i =>
    `<li><strong>${esc(i.name)}:</strong> ${esc(i.description)}</li>`
  ).join('')}</ul>`;
}

// ---------------------------------------------------------------------------
// Full HTML document
// ---------------------------------------------------------------------------

function buildHTML(cv, theme) {
  const { personal, summary, skills, experience, education, interests } = cv;

  const contactParts = [
    personal.email    ? `<a href="mailto:${esc(personal.email)}">${esc(personal.email)}</a>` : null,
    personal.phone    ? `<span>${esc(personal.phone)}</span>` : null,
    personal.location ? `<span>${esc(personal.location)}</span>` : null,
    personal.website  ? `<a href="${esc(personal.website)}">${esc(personal.website)}</a>` : null,
    personal.linkedin ? `<a href="${esc(personal.linkedin)}">${esc(personal.linkedin)}</a>` : null,
  ].filter(Boolean);

  const fontImport = theme.fontUrl
    ? `<link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="${esc(theme.fontUrl)}">`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(personal.name)} — CV</title>
  ${fontImport}
  <style>
    :root {
      ${themeToCSS(theme)}
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: var(--font-family);
      font-size: var(--base-font-size);
      line-height: var(--line-height);
      color: var(--text);
      background: #fff;
    }

    .page {
      max-width: var(--page-width);
      margin: 0 auto;
      padding: var(--page-padding);
    }

    /* Header */
    .cv-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      padding-bottom: 8px;
    }

    h1 {
      font-size: var(--name-size);
      font-weight: 400;
      color: var(--text);
      letter-spacing: -0.5px;
    }

    .contact {
      text-align: right;
      font-size: var(--contact-size);
      color: var(--subtle);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .contact a { color: var(--accent); text-decoration: none; }
    .contact a:hover { text-decoration: underline; }

    /* Sections */
    section { margin-bottom: 28px; }

    h2 {
      font-size: var(--heading-size);
      font-weight: 400;
      color: var(--text);
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 12px;
    }

    /* Summary */
    .summary p { color: var(--body); }

    /* Skills */
    .skill-row {
      display: flex;
      align-items: baseline;
      gap: 10px;
      margin-bottom: 7px;
      flex-wrap: wrap;
    }

    .skill-category {
      font-size: 12px;
      font-weight: 600;
      color: var(--subtle);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      white-space: nowrap;
      min-width: 110px;
    }

    .skill-chips { display: flex; flex-wrap: wrap; gap: 5px; }

    .chip {
      background: var(--chip-bg);
      color: var(--chip-color);
      font-size: 12px;
      padding: 2px 9px;
      border-radius: 12px;
      white-space: nowrap;
    }

    /* Experience */
    .experience-entry {
      margin-bottom: 22px;
      page-break-inside: avoid;
    }

    .entry-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 4px;
      flex-wrap: wrap;
      gap: 4px;
    }

    .entry-title { font-weight: 600; font-size: var(--role-size); }

    .role-title { color: var(--role-color); }

    .entry-meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
    }

    .entry-summary {
      color: var(--subtle);
      font-style: italic;
      margin-bottom: 10px;
      font-size: var(--summary-size);
    }

    .entry-rule {
      border: none;
      border-top: 1px dotted var(--border);
      margin: 8px 0 10px;
    }

    ul {
      padding-left: 18px;
      margin: 6px 0;
    }

    li { margin-bottom: 3px; color: var(--body); }

    /* Projects */
    .projects-section {
      margin-top: 12px;
      padding-left: 16px;
      border-left: 3px solid var(--border);
    }

    h4 {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      font-weight: 600;
      margin-bottom: 8px;
    }

    .project { margin-bottom: 14px; }

    .project-name {
      font-weight: 600;
      font-size: 13px;
      color: var(--body);
      margin-bottom: 2px;
    }

    .project-desc {
      font-style: italic;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 4px;
    }

    /* Education */
    .education-entry { margin-bottom: 16px; page-break-inside: avoid; }

    .edu-institution {
      font-weight: 600;
      color: var(--accent);
      margin-bottom: 4px;
    }

    /* Interests */
    .interests-list { list-style: none; padding: 0; }
    .interests-list li { margin-bottom: 4px; }

    /* Print */
    @media print {
      body { font-size: 12px; }
      .page { padding: 0; max-width: 100%; }
      h1 { font-size: 1.8em; }
      .experience-entry, .education-entry { page-break-inside: avoid; }
      a { color: inherit; text-decoration: none; }
    }
  </style>
</head>
<body>
  <div class="page">

    <header class="cv-header">
      <h1>${esc(personal.name)}</h1>
      <div class="contact">
        ${contactParts.join('\n        ')}
      </div>
    </header>

    <section class="summary">
      <h2>Summary</h2>
      <p>${esc(summary)}</p>
    </section>

    <section class="skills">
      <h2>Skills</h2>
      ${renderSkills(skills)}
    </section>

    <section class="experience">
      <h2>Experience</h2>
      ${renderExperience(experience)}
    </section>

    <section class="education">
      <h2>Education</h2>
      ${renderEducation(education)}
    </section>

    ${interests && interests.length ? `
    <section class="interests">
      <h2>Personal Interests</h2>
      ${renderInterests(interests)}
    </section>` : ''}

  </div>
</body>
</html>`;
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
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle0' });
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
  const { format, themePath } = parseArgs();
  const cv    = loadAndValidate();
  const theme = loadTheme(themePath);
  const html  = buildHTML(cv, theme);
  const htmlPath = writeHTML(html);

  if (format === 'pdf' || format === 'all') {
    await writePDF(htmlPath);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
