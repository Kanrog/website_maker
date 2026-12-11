# Free Website Template with Google Sheets CMS

Create your own website for **FREE** using GitHub Pages and Google Sheets.

Have a look at my example site - https://kanrog.github.io/website_maker/

---

## What is it?

### Websites Made Simple ###

Transform a Google Sheet into a live website in 15 minutes. Perfect for projects, portfolios, event promotions, and personal websites. No coding, no hosting fees, no complications.

## What You Get

- **Edit Like a Spreadsheet** - Update your entire website from Google Sheets
- **Host for Free** - Deploy on GitHub Pages with zero costs
- **Go Live Fast** - Changes show up when you refresh the page
- **No Technical Skills Required** - Perfect for non-developers
- **Own Your Content** - Complete control over your site and data
- **Themes, Fonts and Layouts** - Pick a look and lay out each section from the sheet
- **Multiple Pages** - Add a menu with more pages, each from its own tab
- **Contact Forms** - Embed a Google Form, free and with no server

## What It's Not

- **Not a Backend Solution** - No user accounts, logins, or databases
- **Not for Complex Apps** - Limited to static content
- **Not E-Commerce Ready** - Can't handle transactions or inventory

## Best For

- ✅ Quick project showcases and portfolios
- ✅ Event websites and landing pages
- ✅ Personal brands and online presence
- ✅ Static content that doesn't change frequently

**Perfect if you need a simple, professional website fast. Not ideal for complex applications.**

---

## What You Need

- A GitHub account (free)
- A Google account (free)
- 15 minutes

## Setup

### 1. Create a GitHub Account

1. Go to https://github.com
2. Click "Sign up"
3. Follow the steps to create your account
4. Verify your email address

### 2. Fork This Repository

1. Go to this repository and click "Fork" at the top right
2. In the fork settings, name your repository: `YOUR_USERNAME.github.io` (replace `YOUR_USERNAME` with your actual GitHub username)
   - This naming convention gives you a clean URL without `/website` at the end
   - Example: If your username is `kanrog`, name it `kanrog.github.io` for the URL `https://kanrog.github.io`
   - You can also add on to an existing repo by giving it another name, like `example`. This way you'll get `YOUR_USERNAME.github.io/example`
3. Click "Create fork"

### 3. Create a Google Sheet

1. Click this link to make a copy of the template sheet: [Copy Template Sheet](https://docs.google.com/spreadsheets/d/1cLMaglrhcWkKaleRF6-ZwZtvSn0eNT9xfonY_QfRP1s/copy)
2. A new sheet will be created in your Google Drive - this is your copy to edit
3. Click "Share" → under "General access" choose "Anyone with the link" → "Viewer"

### 4. Enable GitHub Pages

1. In your repository, go to Settings → Pages
2. Under "Build and deployment", set Source to "Deploy from a branch", pick the "main" branch and click Save
3. After a minute or two your site is live at `https://YOUR_USERNAME.github.io/` (or `https://YOUR_USERNAME.github.io/REPO_NAME/` if you used another repository name). It still shows the example content until you connect your Sheet.

### 5. Connect Your Sheet

**The easy way:** open the setup checker on your new site: `https://YOUR_USERNAME.github.io/setup.html` (or `.../REPO_NAME/setup.html`).

1. Paste the link to your Google Sheet (copy it from your browser's address bar)
2. Click "Check my Sheet". It tells you if anything is wrong, like the Sheet not being shared, and lets you preview your site
3. Follow its link to `config.js` on GitHub, paste in the line it gives you, and click "Commit changes"

**By hand:** open `config.js` in your repository, click the pencil icon, paste your Sheet link between the quotes after `SHEET:`, and commit. `config.js` is the only file you ever need to edit.

### 6. Add Images to Your Repository

1. In your GitHub repository, click on the `images` folder
2. Click "Add file" → "Upload files"
3. Drag and drop your images into the folder
4. Commit the changes
5. In your Google Sheet, use the image path: `images/your-image.jpg`
   - Example: `images/hero.jpg`, `images/about.jpg`
   - This works whether your site is at `YOUR_USERNAME.github.io` or `YOUR_USERNAME.github.io/example`
- You can also use any public image URL (starting with `https://`)

---

## How to Update Your Website

Just edit your Google Sheet. Your website picks up the changes when you refresh the page (Google can take a minute or so to pass on the newest version).

### Sheet layout

The content tab (**Sheet1**) has two parts. The site finds them by the labels in column A, so you can insert or remove rows freely, as long as the labels stay:

| Column A label | What it does |
|----------------|--------------|
| `Field Name` | The row **below** it is the site header: title, hero image, slogan, introduction text, footer text |
| `Section Header` | Every row **below** it is a section of your site |

Section columns: **Section Header**, **Link URL**, **Image URL**, **Section Text Content** and **Layout** (column E).

### Adding Sections

Add a row below the `Section Header` row. Each row becomes a section on your website—no coding required.

- A section needs at least one of: a header, an image or text
- If you add a link but no header, the image becomes the link
- Rows with only `-`, `--` or `---` in them are skipped, so you can use them as spacers

### Section layouts

Type one of these in the **Layout** column (column E) of a section. Leave it empty for the normal layout.

| Layout | What it looks like |
|--------|--------------------|
| *(empty)* | Header, image, then text |
| `image left` | Image on the left, header and text beside it |
| `image right` | Image on the right, header and text beside it |
| `card` | A card. Rows of cards next to each other become a grid, great for projects, services or team members |
| `gallery` | A grid of images. Put several images in the Image URL cell, one per line (Alt+Enter) or separated by spaces |
| `button` | The link is shown as a button (says "Learn more" unless you give it text, see below) |
| `form` | Embeds a Google Form. Put the form's link in Link URL |

### Buttons

Write the link as `Button text | https://example.com` and it shows as a button with that text, in any layout. A plain link (just the URL) makes the section header clickable instead.

Links starting with `#/` go to one of your own pages, for example `See my work | #/projects`.

### Contact form

1. Make a form at https://forms.google.com (answers are collected in Google Forms or a Sheet, for free)
2. Click **Send**, choose the link tab, and copy the link
3. Add a section with that link in **Link URL** and `form` in **Layout**

### More pages

Add a tab named **Pages** to your Sheet to get a menu at the top of your site:

| Menu Label | Tab Name |
|------------|----------|
| Home | Sheet1 |
| Projects | Projects |
| About | About |
| GitHub | https://github.com/YOUR_USERNAME |

1. Row 1 holds the labels `Menu Label` and `Tab Name`
2. Each row below is a menu item, in order. `Tab Name` must match the tab's name exactly
3. Make each page by duplicating **Sheet1** (right-click the tab → Duplicate), renaming it, and changing its content. A page's header row is optional; leave it empty for a page with just sections
4. A `Tab Name` starting with `https://` makes the menu item an outside link
5. The footer comes from **Sheet1** and is shown on every page

### Customizing Style

Use the **Styling** tab in your Google Sheet. Column A is the label, column B the colour (or name), column C the size. Every row is optional:

| Label (column A) | Column B | Column C |
|------------------|----------|----------|
| `Theme` | `classic`, `dark`, `minimal`, `ocean`, `sunset` or `forest` | |
| `Font` | Any [Google Font](https://fonts.google.com) name, like `Inter` or `Lora` | |
| `Heading Font` | A Google Font for the headings, like `Playfair Display` | |
| `Main Header Background` | Colour | |
| `Main Header Gradient` | Second colour, fades from the background colour into this one | |
| `Site Header Text` | Colour | Size, like `48px` |
| `Section Background` | Colour | |
| `Section Header Text` | Colour | Size |
| `Section Body Text` | Colour | Size |
| `Footer Background` | Colour | |
| `Footer Text` | Colour | |
| `Link Hover Color` | Colour | |
| `Accent Color` | Colour of buttons and the active menu item | |

A theme sets all the colours and fonts at once. Anything you fill in on the other rows wins over the theme, so to use a theme as it is, clear the colour cells.

---

## Tips

- Use hex color codes: `#FF5733`. You can find them using a tool like https://imagecolorpicker.com/color-code
- Include units for sizes: `24px`
- For images, upload them to the `images` folder and use `images/your-image.jpg`, or use any public image URL
- Keep text concise for better readability
- Line breaks inside a cell (Alt+Enter, or Cmd+Enter on Mac) show up as line breaks on the site
- Text cells can also contain simple HTML, like `<b>bold</b>` or `<a href="https://example.com">a link</a>`
- Something not showing up? Open `setup.html` on your site and check your Sheet there
- **Only give edit access to your sheet to people you trust.** Anything typed into it ends up on your website, including HTML and scripts

---

## Better link previews (optional)

Your site is built in the visitor's browser, so search engines and link previews (Discord, Facebook, Slack and so on) may see only "Loading your website...". The included GitHub Action fixes that by building a ready-made copy of your home page, with your title, description and hero image as the preview. It rebuilds every hour and whenever you change the repository; visitors still see Sheet changes right away.

To turn it on:

1. In your repository, go to Settings → Pages and set Source to **GitHub Actions**
2. Go to Settings → Secrets and variables → Actions → **Variables** tab, and add a repository variable named `STATIC_BUILD` with the value `true`
3. Go to the **Actions** tab (on a fork, click the button to enable workflows), open **Static build** and click **Run workflow**

To turn it off again, set Pages Source back to "Deploy from a branch" and delete the variable.

---

## Files

| File | What it is |
|------|------------|
| `config.js` | Your settings: the Sheet link and tab names. The only file you need to edit |
| `index.html` | The page and its default styles |
| `site.js` | Reads your Sheet and builds the site |
| `setup.html` | The setup checker |
| `images/` | Your images |
| `scripts/build.js`, `.github/workflows/` | The optional static build |

---

## Future plans

- More section layouts, like video embeds and quotes
- Use hex value in sheet to set the color in each row to display automatically

---

## License

MIT - see [LICENSE](LICENSE). Use it for anything, including commercial sites.
