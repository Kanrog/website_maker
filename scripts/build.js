// Static build (optional).
//
// Renders the home page from your Google Sheet ahead of time and writes the
// whole site to _site/, so search engines and link previews (Discord,
// Facebook, Slack...) see your real title, text and image instead of
// "Loading...". The page still refreshes from the Sheet in the browser.
//
// Run by .github/workflows/static-build.yml. To try it yourself:
//   node scripts/build.js
// Needs Node 18 or newer. SITE_URL (your site's address) is used for the
// preview image link.

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SiteMaker = require('../site.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');
const SKIP = new Set(['.git', '.github', '_site', 'scripts', 'node_modules']);

function readConfig() {
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), context);
    return context.window.SITE_CONFIG || {};
}

function copyDir(from, to) {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        if (SKIP.has(entry.name)) continue;
        const src = path.join(from, entry.name);
        const dst = path.join(to, entry.name);
        if (entry.isDirectory()) copyDir(src, dst);
        else fs.copyFileSync(src, dst);
    }
}

function absoluteUrl(url, base) {
    if (!url || !base) return '';
    try {
        return new URL(url, base.replace(/\/?$/, '/')).href;
    } catch (e) {
        return '';
    }
}

// Replaces exactly one occurrence, so a changed index.html fails loudly
function replaceOnce(html, search, replacement) {
    const count = html.split(search).length - 1;
    if (count !== 1) throw new Error('Expected "' + search + '" once in index.html, found it ' + count + ' times.');
    return html.replace(search, () => replacement);
}

async function main() {
    const config = readConfig();
    const sheetId = SiteMaker.extractSheetId(config.SHEET || config.SHEET_ID);
    if (!sheetId) throw new Error('No valid Google Sheet link in config.js (SHEET).');

    const site = await SiteMaker.loadSite(sheetId, config);
    if (site.error) {
        throw new Error(SiteMaker.stripHTML(SiteMaker.errorText(site.error, site)));
    }

    const page = site.home;
    const meta = SiteMaker.pageMeta(site, page, { slug: '' });
    const esc = SiteMaker.escapeHTML;
    const siteUrl = process.env.SITE_URL || '';
    const image = absoluteUrl(meta.image, siteUrl);

    let head = '<meta property="og:type" content="website">\n' +
        '    <meta property="og:title" content="' + esc(meta.title) + '">\n' +
        '    <meta property="og:description" content="' + esc(meta.description) + '">\n';
    if (siteUrl) head += '    <meta property="og:url" content="' + esc(siteUrl.replace(/\/?$/, '/')) + '">\n';
    if (image) {
        head += '    <meta property="og:image" content="' + esc(image) + '">\n' +
            '    <meta name="twitter:card" content="summary_large_image">\n';
    }
    SiteMaker.fontUrls(site.styling).forEach((url, i) => {
        head += '    <link id="sheet-font-' + i + '" rel="stylesheet" href="' + esc(url) + '">\n';
    });
    head += '    <style id="sheet-style">' + SiteMaker.styleCSS(site.styling) + '</style>';

    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    html = replaceOnce(html, '<title>My Website</title>', '<title>' + esc(meta.title) + '</title>');
    html = replaceOnce(html, '<meta name="description" content="">', '<meta name="description" content="' + esc(meta.description) + '">');
    html = replaceOnce(html, '<!-- build:head -->', head);
    html = replaceOnce(html, '<div id="loading">', '<div id="loading" class="hidden">');
    html = replaceOnce(html, '<div id="content"><!-- build:content --></div>',
        '<div id="content" class="visible" data-prerendered>' + SiteMaker.renderPage(site, page, '') + '</div>');

    fs.rmSync(OUT, { recursive: true, force: true });
    copyDir(ROOT, OUT);
    fs.writeFileSync(path.join(OUT, 'index.html'), html);

    console.log('Built _site/ for "' + meta.title + '": ' + page.sections.length + ' sections, ' +
        site.menu.length + ' menu items' + (image ? ', preview image ' + image : '') + '.');
}

main().catch(error => {
    console.error('Static build failed: ' + error.message);
    process.exit(1);
});
