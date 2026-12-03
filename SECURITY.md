# Security policy

## Reporting a vulnerability

Please don't open a public issue for a security problem. Report it privately instead, through GitHub: go to the repository's **Security** tab and choose **Report a vulnerability**. Only the maintainer can see the report.

Include what you found, how to reproduce it (a sample PDF, PowerPoint or notes file if one is involved), and what an attacker could do with it. This is a small, volunteer-run project, so fixes are best effort, but reports are read and answered.

## Supported versions

Only the latest release gets security fixes. The app tells you on its Home screen when a newer release is available.

## What counts

Selida Notes opens files from other people: slide decks (PDF and PowerPoint) from course sites, and notes folders someone might share. Anything such a file could do beyond showing slides and notes is in scope, for example:

- running code or reaching Node.js from the app's page
- reading, writing or deleting files outside your notes library
- opening programs or non-web links on your computer

## How the app is protected

- The window runs with Chromium's sandbox and context isolation on, and the page gets only the app's own narrow API (`src/preload/index.ts`), never Node.js or general IPC.
- Every main-process request that names a file is checked: library files must be inside your notes library, and slide decks must be PDF or PowerPoint files (`src/main/library-guard.ts`). Images are only served from inside the library (`src/main/asset-protocol.ts`).
- Only `https:`, `http:` and `mailto:` links are ever handed to the operating system (`src/shared/external-url.ts`).
- The installed app has Electron's fuses set so it can't be started as a plain Node.js runtime or given code through `NODE_OPTIONS` or a debugger port (`electron-builder.yml`).

## Known limitations

- **PowerPoint import skips Protected View.** Importing a `.pptx` or `.ppt` file converts it by opening it in Microsoft PowerPoint through automation, which bypasses the Protected View that Office normally uses for downloaded files. Macros don't run on open, but PowerPoint's own file parsing is exposed to the file. If you don't trust a PowerPoint file, open it in PowerPoint yourself first (in Protected View) and save it as PDF, then import the PDF.
- **The installer isn't code-signed yet**, so Windows SmartScreen warns on install (see the README).
