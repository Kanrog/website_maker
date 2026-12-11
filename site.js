/*
 * Website Maker - builds a website from a Google Sheet.
 *
 * You don't need to edit this file: your settings live in config.js.
 *
 * The same code runs in two places:
 *   - in the browser (index.html), which fetches the sheet on every visit
 *   - in scripts/build.js (optional static build), which renders the home
 *     page ahead of time so search engines and link previews see it
 */
(function (root) {
    'use strict';

    // ============================================
    // CSV
    // ============================================

    // Reads character by character so that quoted fields can contain
    // commas, escaped quotes ("") and line breaks (Alt+Enter in a cell).
    // Every row is kept, even empty ones, so row numbers match the sheet.
    function parseCSV(csv) {
        const rows = [];
        let row = [];
        let field = '';
        let inQuotes = false;

        for (let i = 0; i < csv.length; i++) {
            const char = csv[i];

            if (inQuotes) {
                if (char === '"') {
                    if (csv[i + 1] === '"') {
                        field += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    field += char;
                }
            } else if (char === '"') {
                inQuotes = true;
            } else if (char === ',') {
                row.push(field.trim());
                field = '';
            } else if (char === '\n' || char === '\r') {
                if (char === '\r' && csv[i + 1] === '\n') i++;
                row.push(field.trim());
                rows.push(row);
                row = [];
                field = '';
            } else {
                field += char;
            }
        }

        if (field !== '' || row.length > 0) {
            row.push(field.trim());
            rows.push(row);
        }

        return rows;
    }

    // ============================================
    // SMALL HELPERS
    // ============================================

    function escapeHTML(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // Values placed inside src="", href="" and alt=""
    const escapeAttr = escapeHTML;

    // Plain text version of a value that may contain HTML
    function stripHTML(value) {
        return String(value)
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // "/images/x.jpg" points at the domain root and breaks on a project site
    // (username.github.io/repo-name/), so treat it as "images/x.jpg".
    function resolveImagePath(path) {
        if (path.startsWith('/images/')) return path.slice(1);
        return path;
    }

    // Line breaks typed inside a cell become <br> tags
    function formatText(text) {
        return text.replace(/\r?\n/g, '<br>');
    }

    // A cell that is empty or only holds a placeholder like "-", "--" or "---"
    function isPlaceholder(value) {
        return /^-*$/.test(String(value).trim());
    }

    // Cell value, with placeholders treated as empty
    function cell(row, index) {
        const value = (row && index >= 0 && row[index]) || '';
        return isPlaceholder(value) ? '' : value;
    }

    function slugify(text) {
        const slug = stripHTML(text)
            .toLowerCase()
            .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ß/g, 'ss')
            .normalize('NFKD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        return slug || 'page';
    }

    // Links that stay on this site (other pages) open in the same tab
    function linkTarget(url) {
        return url.startsWith('#') ? '' : ' target="_blank" rel="noopener"';
    }

    // A link cell can be just a URL, or "Button text | URL"
    function parseLink(value) {
        if (!value) return { label: '', url: '' };
        const bar = value.indexOf('|');
        if (bar === -1) return { label: '', url: value.trim() };
        return { label: value.slice(0, bar).trim(), url: value.slice(bar + 1).trim() };
    }

    // ============================================
    // GOOGLE SHEET ACCESS
    // ============================================

    // Accepts a full Google Sheets link or just the ID
    function extractSheetId(input) {
        const value = String(input || '').trim();
        const match = value.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
        if (match) return match[1] === 'e' ? '' : match[1];
        if (/^[a-zA-Z0-9_-]{20,}$/.test(value)) return value;
        return '';
    }

    // "Publish to web" links (/d/e/...) can't be read this way
    function isPublishedLink(input) {
        return /\/spreadsheets\/d\/e\//.test(String(input || ''));
    }

    function tabUrl(sheetId, tabName) {
        return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(sheetId) +
            '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(tabName);
    }

    // Returns { rows, text } or { error }
    async function fetchTab(sheetId, tabName) {
        let response;
        try {
            response = await fetch(tabUrl(sheetId, tabName), { cache: 'no-store' });
        } catch (e) {
            // In the browser, an unshared sheet redirects to a Google login
            // page, which the browser blocks: it ends up here.
            return { error: 'unreachable' };
        }
        if (response.status === 404 || response.status === 400) return { error: 'not-found' };
        if (!response.ok) return { error: 'http', status: response.status };
        const text = await response.text();
        if (/^\s*</.test(text)) return { error: 'not-shared' }; // an HTML login page, not CSV
        return { rows: parseCSV(text), text: text };
    }

    // Google returns the FIRST tab when a tab name doesn't exist, so each tab
    // type is recognised by the labels in its first row.
    function firstColumn(rows) {
        return rows.map(row => (row[0] || '').trim().toLowerCase());
    }

    function looksLikeContent(rows) {
        const col = firstColumn(rows);
        return col.includes('field name') || col.includes('section header');
    }

    function looksLikeStyling(rows) {
        return !!rows[0] && /colou?r/i.test(rows[0][1] || '');
    }

    function looksLikePages(rows) {
        return !!rows[0] && /menu|tab name/i.test((rows[0][0] || '') + ' ' + (rows[0][1] || ''));
    }

    function tabNames(config) {
        return {
            content: config.CONTENT_TAB || config.CONTENT_SHEET_NAME || 'Sheet1',
            styling: config.STYLING_TAB || config.STYLING_SHEET_NAME || 'Styling',
            pages: config.PAGES_TAB || 'Pages'
        };
    }

    // ============================================
    // READING A CONTENT TAB
    // ============================================

    // Field name -> [pattern to find its column by label, column if not found]
    const HEADER_FIELDS = {
        title: [/title/i, 1],
        image: [/image/i, 2],
        slogan: [/slogan/i, 3],
        intro: [/intro/i, 4],
        footer: [/footer/i, 5]
    };

    const SECTION_FIELDS = {
        header: [/header|title/i, 0],
        link: [/link/i, 1],
        image: [/image/i, 2],
        text: [/text|content/i, 3],
        layout: [/layout/i, 4]
    };

    function findLabelRow(rows, label) {
        return firstColumn(rows).indexOf(label);
    }

    function columnMap(labelRow, fields, firstColumnIndex) {
        const map = {};
        for (const key in fields) {
            const pattern = fields[key][0];
            let index = -1;
            if (labelRow) {
                for (let i = firstColumnIndex; i < labelRow.length; i++) {
                    if (pattern.test(labelRow[i] || '')) { index = i; break; }
                }
            }
            map[key] = index >= 0 ? index : fields[key][1];
        }
        return map;
    }

    function pick(row, map) {
        const result = {};
        for (const key in map) result[key] = cell(row, map[key]);
        return result;
    }

    // Finds the "Field Name" and "Section Header" label rows instead of
    // relying on fixed row numbers, so inserting rows doesn't break the site.
    function readPage(rows) {
        const fieldRow = findLabelRow(rows, 'field name');
        const sectionRow = findLabelRow(rows, 'section header');
        let header = null;
        let sectionStart;
        let sectionMap;

        if (fieldRow >= 0) {
            header = pick(rows[fieldRow + 1], columnMap(rows[fieldRow], HEADER_FIELDS, 1));
        } else if (sectionRow < 0) {
            // No label rows at all: use the original fixed layout
            header = pick(rows[1], columnMap(null, HEADER_FIELDS, 1));
        }

        if (sectionRow >= 0) {
            sectionMap = columnMap(rows[sectionRow], SECTION_FIELDS, 0);
            sectionStart = sectionRow + 1;
        } else {
            sectionMap = columnMap(null, SECTION_FIELDS, 0);
            sectionStart = fieldRow >= 0 ? fieldRow + 4 : 5;
        }

        const sections = [];
        for (let i = sectionStart; i < rows.length; i++) {
            const section = pick(rows[i], sectionMap);
            if (!section.header && !section.image && !section.text) continue;
            const label = section.header.trim().toLowerCase();
            if (label === 'section header' || label === 'field name') continue;
            sections.push(section);
        }

        return { header: header, sections: sections };
    }

    // ============================================
    // READING THE PAGES TAB (menu)
    // ============================================

    function readMenu(rows, contentTab) {
        const labelRow = rows[0] || [];
        const labelCol = labelRow.findIndex(v => /menu|label/i.test(v));
        const tabCol = labelRow.findIndex(v => /tab|page|link|url/i.test(v) && !/menu label/i.test(v));
        const lc = labelCol >= 0 ? labelCol : 0;
        const tc = tabCol >= 0 ? tabCol : 1;

        const menu = [];
        const used = new Set();
        for (let i = 1; i < rows.length; i++) {
            const label = cell(rows[i], lc);
            const tab = cell(rows[i], tc);
            if (!label || !tab) continue;

            if (/^(https?:|mailto:|tel:)/i.test(tab)) {
                menu.push({ label: label, url: tab });
                continue;
            }

            let slug = tab === contentTab ? '' : slugify(label);
            if (slug && used.has(slug)) {
                let n = 2;
                while (used.has(slug + '-' + n)) n++;
                slug = slug + '-' + n;
            }
            used.add(slug);
            menu.push({ label: label, tab: tab, slug: slug });
        }

        if (!menu.some(item => item.slug === '')) {
            menu.unshift({ label: 'Home', tab: contentTab, slug: '' });
        }
        return menu.length > 1 ? menu : [];
    }

    // ============================================
    // STYLING AND THEMES
    // ============================================

    const THEMES = {
        classic: {
            headerBg: '#667eea', headerBg2: '#764ba2', headerText: '#ffffff',
            pageBg: '#ffffff', altBg: '#f9f9f9', border: 'rgba(0,0,0,0.07)',
            sectionHeader: '#333333', bodyText: '#555555',
            footerBg: '#333333', footerText: '#ffffff',
            accent: '#667eea', accentText: '#ffffff', font: '', headingFont: ''
        },
        dark: {
            headerBg: '#0f172a', headerBg2: '#1e293b', headerText: '#f8fafc',
            pageBg: '#0f172a', altBg: '#1e293b', border: 'rgba(255,255,255,0.08)',
            sectionHeader: '#f8fafc', bodyText: '#cbd5e1',
            footerBg: '#020617', footerText: '#94a3b8',
            accent: '#60a5fa', accentText: '#0f172a', font: 'Inter', headingFont: ''
        },
        minimal: {
            headerBg: '#ffffff', headerBg2: '#ffffff', headerText: '#111111',
            pageBg: '#ffffff', altBg: '#ffffff', border: 'rgba(0,0,0,0.08)',
            sectionHeader: '#111111', bodyText: '#444444',
            footerBg: '#ffffff', footerText: '#666666',
            accent: '#111111', accentText: '#ffffff', font: 'Inter', headingFont: 'Playfair Display'
        },
        ocean: {
            headerBg: '#0f766e', headerBg2: '#0369a1', headerText: '#ffffff',
            pageBg: '#f8fcff', altBg: '#e0f2fe', border: 'rgba(3,105,161,0.12)',
            sectionHeader: '#0c4a6e', bodyText: '#334155',
            footerBg: '#0c4a6e', footerText: '#e0f2fe',
            accent: '#0284c7', accentText: '#ffffff', font: 'Nunito', headingFont: ''
        },
        sunset: {
            headerBg: '#f97316', headerBg2: '#db2777', headerText: '#ffffff',
            pageBg: '#fffaf5', altBg: '#ffedd5', border: 'rgba(124,45,18,0.1)',
            sectionHeader: '#7c2d12', bodyText: '#57534e',
            footerBg: '#431407', footerText: '#fed7aa',
            accent: '#ea580c', accentText: '#ffffff', font: 'Poppins', headingFont: ''
        },
        forest: {
            headerBg: '#166534', headerBg2: '#3f6212', headerText: '#f0fdf4',
            pageBg: '#fbfdf7', altBg: '#ecfccb', border: 'rgba(20,83,45,0.1)',
            sectionHeader: '#14532d', bodyText: '#3f3f46',
            footerBg: '#14532d', footerText: '#dcfce7',
            accent: '#15803d', accentText: '#ffffff', font: 'Lora', headingFont: ''
        }
    };

    // Styling tab: column A label, column B colour (or name), column C size
    function readStyling(rows) {
        const get = (label, col) => {
            const row = rows.find(r => (r[0] || '').trim().toLowerCase() === label);
            return row ? cell(row, col).trim() : '';
        };
        return {
            theme: get('theme', 1),
            headerBg: get('main header background', 1),
            headerBg2: get('main header gradient', 1),
            headerText: get('site header text', 1),
            titleSize: get('site header text', 2),
            sectionBg: get('section background', 1),
            sectionHeader: get('section header text', 1),
            sectionTitleSize: get('section header text', 2),
            bodyText: get('section body text', 1),
            bodySize: get('section body text', 2),
            footerBg: get('footer background', 1),
            footerText: get('footer text', 1),
            linkHover: get('link hover color', 1) || get('link hover colour', 1),
            accent: get('accent color', 1) || get('accent colour', 1),
            font: get('font', 1),
            headingFont: get('heading font', 1)
        };
    }

    // The theme gives the defaults; anything filled in on the Styling tab wins
    function resolveStyle(styling) {
        const s = styling || {};
        const themeName = (s.theme || 'classic').trim().toLowerCase();
        const v = Object.assign({}, THEMES[themeName] || THEMES.classic);

        if (s.headerBg) {
            v.headerBg = s.headerBg;
            v.headerBg2 = s.headerBg2 || s.headerBg;
        } else if (s.headerBg2) {
            v.headerBg2 = s.headerBg2;
        }
        if (s.headerText) v.headerText = s.headerText;
        if (s.sectionBg) { v.pageBg = s.sectionBg; v.altBg = s.sectionBg; }
        if (s.sectionHeader) v.sectionHeader = s.sectionHeader;
        if (s.bodyText) v.bodyText = s.bodyText;
        if (s.footerBg) v.footerBg = s.footerBg;
        if (s.footerText) v.footerText = s.footerText;
        v.linkHover = s.linkHover || s.accent || v.accent;
        if (s.accent) v.accent = s.accent;
        if (s.font) v.font = s.font;
        if (s.headingFont) v.headingFont = s.headingFont;
        v.titleSize = s.titleSize;
        v.sectionTitleSize = s.sectionTitleSize;
        v.bodySize = s.bodySize;
        return v;
    }

    // Keep sheet values from breaking out of the CSS
    function cssValue(value) {
        return String(value).replace(/[;{}<>\\]/g, '').trim();
    }

    function fontStack(name) {
        return "'" + cssValue(name).replace(/'/g, '') + "', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    }

    function styleCSS(styling) {
        const v = resolveStyle(styling);
        const vars = {
            '--header-bg': v.headerBg,
            '--header-bg-2': v.headerBg2,
            '--header-text': v.headerText,
            '--page-bg': v.pageBg,
            '--alt-bg': v.altBg,
            '--border': v.border,
            '--section-header': v.sectionHeader,
            '--body-text': v.bodyText,
            '--footer-bg': v.footerBg,
            '--footer-text': v.footerText,
            '--accent': v.accent,
            '--accent-text': v.accentText,
            '--link-hover': v.linkHover,
            '--site-title-size': v.titleSize,
            '--section-title-size': v.sectionTitleSize,
            '--body-size': v.bodySize
        };
        let css = ':root{';
        for (const name in vars) {
            if (vars[name]) css += name + ':' + cssValue(vars[name]) + ';';
        }
        if (v.font) css += '--font:' + fontStack(v.font) + ';';
        if (v.headingFont) css += '--heading-font:' + fontStack(v.headingFont) + ';';
        else if (v.font) css += '--heading-font:var(--font);';
        return css + '}';
    }

    // Google Fonts stylesheets for the chosen fonts (empty if none).
    // One link per font, and the bold weight in its own request: Google
    // rejects the whole request if a font has no bold, so the regular
    // weight must not depend on it.
    function fontUrls(styling) {
        const v = resolveStyle(styling);
        const names = [v.font, v.headingFont].filter(Boolean);
        const urls = [];
        names.filter((name, i) => names.indexOf(name) === i).forEach(name => {
            const family = 'https://fonts.googleapis.com/css2?family=' +
                encodeURIComponent(cssValue(name)).replace(/%20/g, '+');
            urls.push(family + '&display=swap');
            urls.push(family + ':wght@700&display=swap');
        });
        return urls;
    }

    // ============================================
    // RENDERING
    // ============================================

    function renderHeader(header) {
        if (!header || !(header.title || header.image || header.slogan || header.intro)) return '';
        let html = '<header class="site-header"><div class="container">';
        if (header.title) html += '<h1>' + header.title + '</h1>';
        if (header.image) {
            html += '<img src="' + escapeAttr(resolveImagePath(header.image)) + '" alt="' +
                escapeAttr(stripHTML(header.title)) + '" class="hero-image">';
        }
        if (header.slogan) html += '<p class="slogan">' + formatText(header.slogan) + '</p>';
        if (header.intro) html += '<p class="intro-text">' + formatText(header.intro) + '</p>';
        return html + '</div></header>';
    }

    function renderButton(link, fallbackLabel) {
        if (!link.url) return '';
        const label = link.label || fallbackLabel;
        if (!label) return '';
        return '<a class="button" href="' + escapeAttr(link.url) + '"' + linkTarget(link.url) + '>' +
            escapeHTML(label) + '</a>';
    }

    function renderImage(src, alt) {
        return '<img src="' + escapeAttr(resolveImagePath(src)) + '" alt="' + escapeAttr(stripHTML(alt)) + '" loading="lazy">';
    }

    // Heading; linked when the link has no button text
    function renderHeading(section, link, tag) {
        if (!section.header) return '';
        if (link.url && !link.label) {
            return '<' + tag + '><a href="' + escapeAttr(link.url) + '"' + linkTarget(link.url) + '>' +
                section.header + '</a></' + tag + '>';
        }
        return '<' + tag + '>' + section.header + '</' + tag + '>';
    }

    function renderText(section) {
        return section.text ? '<p>' + formatText(section.text) + '</p>' : '';
    }

    function normaliseLayout(value) {
        const layout = String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
        const aliases = {
            'left': 'image-left', 'image-left': 'image-left',
            'right': 'image-right', 'image-right': 'image-right',
            'card': 'card', 'cards': 'card',
            'gallery': 'gallery',
            'button': 'button',
            'form': 'form', 'contact-form': 'form'
        };
        return aliases[layout] || 'default';
    }

    // Turns a Google Form link into its embeddable version
    function formEmbedUrl(url) {
        if (!/docs\.google\.com\/forms\//.test(url)) return url;
        let embed = url.replace(/\/(edit|viewform)(\?.*)?$/, '/viewform');
        if (!/\/viewform$/.test(embed) && !/\/viewform\?/.test(embed)) embed = embed.replace(/\/?$/, '/viewform');
        return embed + (embed.includes('?') ? '&' : '?') + 'embedded=true';
    }

    function renderSectionBody(section) {
        const layout = normaliseLayout(section.layout);
        const link = parseLink(section.link);

        if ((layout === 'image-left' || layout === 'image-right') && section.image) {
            return '<div class="split ' + layout + '">' +
                '<div class="split-media">' + renderImage(section.image, section.header) + '</div>' +
                '<div class="split-body">' + renderHeading(section, link, 'h2') + renderText(section) +
                renderButton(link) + '</div></div>';
        }

        if (layout === 'gallery' && section.image) {
            const images = section.image.split(/\s*,\s+|\s+/).filter(Boolean);
            const items = images.map(src => {
                const path = resolveImagePath(src);
                return '<a href="' + escapeAttr(path) + '" target="_blank" rel="noopener">' +
                    renderImage(path, section.header) + '</a>';
            }).join('');
            return renderHeading(section, link, 'h2') + renderText(section) +
                '<div class="gallery">' + items + '</div>' + renderButton(link);
        }

        if (layout === 'form' && link.url) {
            return renderHeading(section, { url: '' }, 'h2') + renderText(section) +
                '<div class="form-embed"><iframe src="' + escapeAttr(formEmbedUrl(link.url)) +
                '" loading="lazy" title="' + escapeAttr(stripHTML(section.header || 'Form')) + '">Loading form…</iframe></div>';
        }

        if (layout === 'button') {
            return renderHeading(section, { url: '' }, 'h2') +
                (section.image ? renderImage(section.image, section.header) : '') +
                renderText(section) + renderButton(link, 'Learn more');
        }

        // Default layout: header, image, text
        let html = renderHeading(section, link, 'h2');
        if (section.image) {
            const img = renderImage(section.image, section.header);
            // Without a header, a plain link goes on the image instead
            html += (link.url && !link.label && !section.header)
                ? '<a href="' + escapeAttr(link.url) + '"' + linkTarget(link.url) + '>' + img + '</a>'
                : img;
        }
        return html + renderText(section) + renderButton(link);
    }

    function renderCard(section) {
        const link = parseLink(section.link);
        let inner = '';
        if (section.image) inner += renderImage(section.image, section.header);
        inner += '<div class="card-body">';
        if (section.header) inner += '<h3>' + section.header + '</h3>';
        inner += renderText(section);
        inner += renderButton(link);
        inner += '</div>';
        if (link.url && !link.label) {
            return '<a class="card card-link" href="' + escapeAttr(link.url) + '"' + linkTarget(link.url) + '>' + inner + '</a>';
        }
        return '<div class="card">' + inner + '</div>';
    }

    // Consecutive "card" rows are grouped into one grid
    function renderSections(sections) {
        let html = '';
        let count = 0;
        const open = layout => '<section class="content-section layout-' + layout + (count++ % 2 ? ' alt' : '') + '"><div class="container">';

        for (let i = 0; i < sections.length; i++) {
            if (normaliseLayout(sections[i].layout) === 'card') {
                let cards = '';
                while (i < sections.length && normaliseLayout(sections[i].layout) === 'card') {
                    cards += renderCard(sections[i]);
                    i++;
                }
                i--;
                html += open('card') + '<div class="card-grid">' + cards + '</div></div></section>';
            } else {
                html += open(normaliseLayout(sections[i].layout)) + renderSectionBody(sections[i]) + '</div></section>';
            }
        }
        return html;
    }

    function renderNav(menu, currentSlug, siteTitle) {
        if (!menu || !menu.length) return '';
        const links = menu.map(item => {
            if (item.url) {
                return '<li><a class="nav-link" href="' + escapeAttr(item.url) + '"' + linkTarget(item.url) + '>' + escapeHTML(item.label) + '</a></li>';
            }
            const active = item.slug === currentSlug ? ' active' : '';
            return '<li><a class="nav-link' + active + '" href="#/' + item.slug + '">' + escapeHTML(item.label) + '</a></li>';
        }).join('');
        return '<nav class="site-nav"><div class="container">' +
            '<a class="nav-brand" href="#/">' + escapeHTML(stripHTML(siteTitle || '')) + '</a>' +
            '<ul>' + links + '</ul></div></nav>';
    }

    function renderFooter(text) {
        if (!text) return '';
        return '<footer class="site-footer"><div class="container"><p>' + formatText(text) + '</p></div></footer>';
    }

    function renderPageError(message) {
        return '<div class="container"><div class="error-message"><h2>⚠️ This page couldn\'t be loaded</h2><p>' +
            message + '</p></div></div>';
    }

    function siteTitle(site) {
        return (site.home.header && site.home.header.title) || '';
    }

    // Everything that goes inside <div id="content"> for one page
    function renderPage(site, page, slug) {
        let body;
        if (page.error) {
            body = renderPageError(page.error === 'wrong-tab'
                ? 'The tab "' + escapeHTML(page.tab) + '" listed on the Pages tab wasn\'t found in your Google Sheet. Check the spelling (it must match exactly).'
                : errorText(page.error, page));
        } else {
            body = renderHeader(page.header) + renderSections(page.sections);
        }
        return renderNav(site.menu, slug, siteTitle(site)) +
            '<main>' + body + '</main>' +
            renderFooter(site.home.header && site.home.header.footer);
    }

    // Title, description and preview image for a page
    function pageMeta(site, page, item) {
        const title = stripHTML(siteTitle(site));
        const header = (page && page.header) || {};
        const homeHeader = site.home.header || {};
        const fullTitle = item && item.slug
            ? stripHTML(item.label) + (title ? ' | ' + title : '')
            : title;
        return {
            title: fullTitle || 'My Website',
            description: stripHTML(header.intro || homeHeader.intro || '').slice(0, 160),
            image: resolveImagePath(header.image || homeHeader.image || '')
        };
    }

    // ============================================
    // LOADING THE WHOLE SITE
    // ============================================

    async function loadSite(sheetId, config) {
        const tabs = tabNames(config || {});
        const results = await Promise.all([
            fetchTab(sheetId, tabs.content),
            fetchTab(sheetId, tabs.styling),
            fetchTab(sheetId, tabs.pages)
        ]);
        const content = results[0];
        const styling = results[1];
        const pages = results[2];

        if (content.error) return { error: content.error, status: content.status, sheetId: sheetId };
        if (!looksLikeContent(content.rows)) {
            return { error: 'wrong-content-tab', tab: tabs.content, sheetId: sheetId };
        }

        return {
            sheetId: sheetId,
            tabs: tabs,
            home: readPage(content.rows),
            homeText: content.text,
            styling: (!styling.error && looksLikeStyling(styling.rows)) ? readStyling(styling.rows) : {},
            menu: (!pages.error && looksLikePages(pages.rows)) ? readMenu(pages.rows, tabs.content) : [],
            pages: {}
        };
    }

    async function loadPage(site, item) {
        if (!item.slug) return site.home;
        if (site.pages[item.slug]) return site.pages[item.slug];
        const result = await fetchTab(site.sheetId, item.tab);
        let page;
        if (result.error) page = { error: result.error, status: result.status };
        else if (result.text === site.homeText) page = { error: 'wrong-tab', tab: item.tab }; // Google gave back the first tab
        else page = readPage(result.rows);
        site.pages[item.slug] = page;
        return page;
    }

    // ============================================
    // ERROR MESSAGES
    // ============================================

    const SHARE_HELP = 'In your Google Sheet, click <b>Share</b> → under <b>General access</b> choose ' +
        '<b>Anyone with the link</b> → <b>Viewer</b>.';

    function errorText(code, info) {
        info = info || {};
        switch (code) {
            case 'no-sheet':
                return 'No Google Sheet is connected yet. Open <b>config.js</b> and paste the link to your Google Sheet into <code>SHEET</code>.';
            case 'bad-sheet':
                return info.published
                    ? 'That is a "Publish to web" link, which can\'t be used here. Open your Sheet and copy the link from your browser\'s address bar instead (it looks like <code>https://docs.google.com/spreadsheets/d/…/edit</code>).'
                    : 'The <code>SHEET</code> value in <b>config.js</b> doesn\'t look like a Google Sheet link. Copy the link from your browser\'s address bar while the Sheet is open.';
            case 'unreachable':
            case 'not-shared':
                return 'Couldn\'t read your Google Sheet. This almost always means it isn\'t shared yet. ' + SHARE_HELP +
                    ' If it is shared, check your internet connection and that the link in <b>config.js</b> is right.';
            case 'not-found':
                return 'Google couldn\'t find a Sheet with that link. Copy the link again from your browser\'s address bar while the Sheet is open, and check it was pasted in full.';
            case 'wrong-content-tab':
                return 'Your Sheet was found, but not the content tab "' + escapeHTML(info.tab || '') + '". ' +
                    'Rename the content tab back to "' + escapeHTML(info.tab || '') + '", or change <code>CONTENT_TAB</code> in <b>config.js</b>. ' +
                    'The tab also needs its label rows: "Field Name" in column A above the site header and "Section Header" in column A above the sections.';
            case 'http':
                return 'Google Sheets returned an error' + (info.status ? ' (status ' + info.status + ')' : '') + '. Try again in a minute.';
            default:
                return 'Something went wrong while loading the website.';
        }
    }

    // ============================================
    // BROWSER APP
    // ============================================

    function upsertHeadElement(tag, id, attrs) {
        let el = document.getElementById(id);
        if (!el) {
            el = document.createElement(tag);
            el.id = id;
            document.head.appendChild(el);
        }
        for (const name in attrs) {
            if (name === 'text') el.textContent = attrs[name];
            else el.setAttribute(name, attrs[name]);
        }
        return el;
    }

    function applyStyling(styling) {
        upsertHeadElement('style', 'sheet-style', { text: styleCSS(styling) });
        fontUrls(styling).forEach((url, i) => {
            upsertHeadElement('link', 'sheet-font-' + i, { rel: 'stylesheet', href: url });
        });
    }

    function showContent(html) {
        const content = document.getElementById('content');
        content.innerHTML = html;
        document.getElementById('loading').classList.add('hidden');
        content.classList.add('visible');
    }

    function showError(code, info) {
        const setupLink = 'setup.html' + (info && info.sheetId ? '?sheet=' + encodeURIComponent(info.sheetId) : '');
        showContent('<div class="container"><div class="error-message">' +
            '<h2>⚠️ Your website couldn\'t be loaded</h2>' +
            '<p>' + errorText(code, info) + '</p>' +
            '<p class="error-help">Need help? Open the <a href="' + setupLink + '">setup checker</a>, paste your Sheet link, and it will tell you what to fix.</p>' +
            '</div></div>');
    }

    function setMeta(meta) {
        document.title = meta.title;
        const description = document.querySelector('meta[name="description"]');
        if (description) description.setAttribute('content', meta.description);
    }

    async function start() {
        const config = root.SITE_CONFIG || {};
        const params = new URLSearchParams(location.search);
        // ?sheet=... lets the setup page preview a Sheet before it's saved in config.js
        const sheetInput = params.get('sheet') || config.SHEET || config.SHEET_ID || '';
        const content = document.getElementById('content');
        const prerendered = content.hasAttribute('data-prerendered');

        const sheetId = extractSheetId(sheetInput);
        if (!sheetId) {
            showError(sheetInput ? 'bad-sheet' : 'no-sheet', { published: isPublishedLink(sheetInput) });
            return;
        }

        const site = await loadSite(sheetId, config);
        if (site.error) {
            // A static build is already on the page: keep showing it
            if (prerendered) {
                console.warn('Website Maker: could not refresh from the Google Sheet (' + site.error + ').');
                return;
            }
            showError(site.error, site);
            return;
        }

        applyStyling(site.styling);

        let current = 0;
        let firstRender = true;
        async function route() {
            const slug = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
            const item = site.menu.find(m => !m.url && m.slug === slug && slug) || { slug: '' };
            // A plain "#something" anchor that isn't a page: stay where we are
            if (slug && !item.slug && !firstRender && location.hash.indexOf('#/') !== 0) return;

            const token = ++current;
            const page = await loadPage(site, item);
            if (token !== current) return; // a newer click won

            showContent(renderPage(site, page, item.slug));
            setMeta(pageMeta(site, page, item));
            if (!firstRender) window.scrollTo(0, 0);
            firstRender = false;
        }

        window.addEventListener('hashchange', route);
        route();
    }

    // ============================================
    // EXPORTS
    // ============================================

    const api = {
        parseCSV: parseCSV,
        escapeHTML: escapeHTML,
        stripHTML: stripHTML,
        extractSheetId: extractSheetId,
        isPublishedLink: isPublishedLink,
        tabNames: tabNames,
        fetchTab: fetchTab,
        looksLikeContent: looksLikeContent,
        looksLikeStyling: looksLikeStyling,
        looksLikePages: looksLikePages,
        readPage: readPage,
        readMenu: readMenu,
        readStyling: readStyling,
        styleCSS: styleCSS,
        fontUrls: fontUrls,
        renderSections: renderSections,
        renderPage: renderPage,
        pageMeta: pageMeta,
        loadSite: loadSite,
        errorText: errorText,
        THEMES: THEMES,
        start: start
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.SiteMaker = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
