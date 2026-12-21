# ClearRows

Clean a comma-separated file in your browser. Compare the original and cleaned rows, then download a new CSV. No account, installation or internet connection is required.

## Use ClearRows

1. Download the ZIP and extract it. Keep the files in `dist` together.
2. Open `dist/index.html` in a modern browser.
3. Choose **Try an example** for fictional inventory data, or drop one UTF-8 `.csv` file into the page.
4. Switch cleaning rules on or off. Compare **Original** and **Cleaned preview**.
5. Review the data for private details. **Download clean CSV** saves `cleaned.csv`. Choose a new name if that file already exists.
6. **Clear data** removes the current table, releases temporary download URLs and resets the controls.

## What changes

- The first record is a header. Trim whitespace and remove empty rows are on by default.
- Optional header cleanup replaces runs of whitespace with underscores. It does not make headers unique.
- Optional duplicate removal compares all columns after cleaning, keeping the first match. It is case-sensitive. The header is excluded.
- Empty physical lines after the header count as blank rows. Quoted fields may contain commas, doubled quotes and line breaks. Malformed quotes, inconsistent column counts, invalid UTF-8 and NUL characters are rejected.
- The row numbers refer to original data records. Previews show up to 100 data rows, 50 columns and 500 characters per cell. Export includes all kept rows and columns, encoded in UTF-8 with a BOM and CRLF record separators.
- The limits are 10 MiB, 100,000 data rows, 1,024 columns and 500,000 cells including the header. Large files can still take time and memory.

## Privacy and spreadsheet safety

The app uses system fonts and local scripts. It has no upload endpoint, analytics or persistent data store. File contents and the displayed filename are held in tab memory. Closing the tab or clearing the preview cannot erase downloads, browser-managed data or the original file. Reclaiming memory is up to your browser. ClearRows does not remove personal information from CSVs.

Some spreadsheet apps interpret formula-like cells as instructions. ClearRows flags common formula prefixes and, by default, adds a leading apostrophe to those cells **in the download only**. Signed decimal numbers are left numeric. The preview shows the cleaned values before this export step. You can turn protection off for trusted data. This check cannot make every file safe. Inspect unfamiliar files as plain text and use text-only import settings where possible.

## Development

The app uses plain HTML, CSS and JavaScript. No build is required. The optional tests use only synthetic input. From the repository root, run the parser suite with Node.js 20 or later.

```sh
node --test tests/csv.test.cjs
```

For browser tests, install Playwright and the test browser separately. These development tools need network access during installation.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs chromium
```

The test also accepts `firefox`, `webkit`, `chrome` or `msedge` when available. Do not commit real spreadsheets, private data or credentials.
