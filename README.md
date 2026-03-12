# CV Builder

A data-driven CV builder. Content lives in JSON, presentation is controlled by a theme file, and a Node.js build script renders everything to clean HTML and PDF.

## Structure

```
cv-builder/
├── data/
│   ├── cv.json        # Your CV content
│   ├── schema.json    # JSON Schema — validates cv.json at build time
│   └── theme.json     # Design tokens (fonts, colours, sizes)
├── build.js           # Build script
├── output/            # Generated files — git-ignored
│   ├── cv.html
│   └── cv.pdf
└── package.json
```

## Getting started

```bash
npm install
npm run build        # generates output/cv.html and output/cv.pdf
npm run build:html   # HTML only
npm run build:pdf    # PDF only
```

Open `output/cv.html` in a browser to preview. The PDF is A4.

## Editing your CV

Edit `data/cv.json`. The structure is validated against `data/schema.json` on every build — if you make a typo (e.g. `hightlights` instead of `highlights`) the build will stop and tell you exactly what's wrong.

Key sections: `personal`, `summary`, `skills`, `experience`, `education`, `interests`.

Dates use `YYYY-MM` format (e.g. `"2013-07"`). Set `"current": true` on a role to show "Present" as the end date.

## Theming

Edit `data/theme.json` to change fonts, colours, and sizing without touching any code. Every key is optional — omit it to keep the default.

| Token | What it controls |
|---|---|
| `fontFamily` | Body font stack |
| `fontUrl` | Google Fonts `<link>` URL (leave `""` for system fonts) |
| `baseFontSize` | Body text size, e.g. `"13px"` |
| `lineHeight` | Line spacing |
| `pageWidth` | Max content width |
| `pagePadding` | Page inset |
| `accentColor` | Name, section headings, role titles |
| `textColor` | Primary body text |
| `bodyColor` | Paragraph and list text |
| `mutedColor` | Dates and meta info |
| `subtleColor` | Italic summaries and contact info |
| `borderColor` | Dividers and project left-rule |
| `chipBg` / `chipColor` | Skill tag background and text |
| `headingSize` | Section heading font size |
| `nameSize` | Name at the top |

### Multiple themes

Save alternative theme files and pass `--theme` at build time:

```bash
node build.js --format all --theme data/theme-serif.json
```

You can also add named scripts to `package.json`:

```json
"build:serif": "node build.js --format all --theme data/theme-serif.json"
```

### Example — serif font with a green accent

```json
{
  "fontFamily": "'Lora', Georgia, serif",
  "fontUrl": "https://fonts.googleapis.com/css2?family=Lora:wght@400;600;700&display=swap",
  "accentColor": "#276749",
  "borderColor": "#c6f6d5",
  "chipBg": "#f0fff4",
  "chipColor": "#22543d"
}
```
