<h1 align="center">
  <img src="assets/cortana-light.png" alt="Cortana Beta logo" width="160"><br>
  Cortana Beta
</h1>

<p align="center">
  <a href="https://github.com/OkOkYT/cortana-beta/actions/workflows/ci.yml"><img src="https://github.com/OkOkYT/cortana-beta/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/Electron-41-47848F?logo=electron&logoColor=white" alt="Electron 41">
  <a href="https://github.com/OkOkYT/cortana-beta/issues/new"><img src="https://img.shields.io/badge/Report%20an%20issue-grey?logo=github" alt="Report an issue"></a>
</p>

<p align="center">
  <img src="assets/screenshot.png" alt="Cortana Beta screenshot" width="380">
</p>

Cortana Beta is a Windows 10 assistant. It connects to
Microsoft and Bing services: sign-in through the Windows account picker, Microsoft To Do tasks,
Outlook calendar events, Microsoft Graph mail sending, and Bing web, image, and news results.
A Gemini tool-calling assistant decides which of these services to use for each request.

## What it does

- **Chat:** ask questions in the Cortana window. Gemini chooses tools; the app runs them and
  answers with short replies plus cards (weather, date, search results, images, tasks, calendar,
  email draft).
- **Voice:** the microphone button and the Windows logo key + C shortcut start listening. Audio
  is transcribed by Gemini, and replies are spoken aloud.
- **"Hey Cortana":** an offline Windows speech recognizer listens for the wake phrase. When
  Cortana is not in front, a compact Windows 10 voice bar appears at the bottom center without
  taking focus; it transcribes your question and opens the main window with the answer.
  Enable it under **Settings → Talk to Cortana → Wake word**.
- **Account:** sign-in uses MSAL with the Windows broker (WAM), so the Windows account
  picker is used. Only the account identity is cached locally (`session.json` in Electron's
  userData folder) — no tokens are stored in the project.
- **Tray:** the app lives in the system tray with a classic Win32 menu. Closing the window
  hides it to the tray; only **Quit Cortana** exits.
- **Privacy and welcome screens** are stored per signed-in account.

## Requirements

- Windows 10 or 11 (the account broker, tray integration, and voice features are Windows-specific).
- Node.js 22 or newer.
- An Azure app registration with these scopes: `openid`, `profile`, `offline_access`,
  `User.Read`, `Mail.Send`, `Tasks.ReadWrite`, `Calendars.Read`, and the redirect URI
  `ms-appx-web://Microsoft.AAD.BrokerPlugin/19535bda-ac54-4e6e-bc3d-81169d6e1862`.

## Run

```powershell
npm install
npm start
```

`npm run dev` starts the Vite dev server on `http://127.0.0.1:5173` and then opens Electron
against it, with Chromium logging enabled and hot reload active. `npm run build` produces the
renderer pages in `dist/`, which `npm start` loads when present.

Other commands:

| Command | Purpose |
| --- | --- |
| `npm test` | Entry-point, script, syntax, secret and Vite config checks |
| `npm run typecheck` | TypeScript checks of the IPC preload scripts and tests |
| `npm run build` | Vite production build of the three app pages |

Create a gitignored `config.local.json` in the project root with your Gemini key:

```json
{
  "GEMINI_API_KEY": "your-key-here"
}
```

The app loads it at startup; a system environment variable with the same name also works.
For an installed copy, put the same file in `%APPDATA%\cortana-beta\config.local.json` instead.

The MSAL broker is imported directly from `@azure/msal-node-extensions` because the package's
main entry loads `keytar`, whose native add-on is not built for this Electron setup.

## Layout

| Path | Purpose |
| --- | --- |
| `main.js` | Electron app, windows, native Win32 tray menu, wake word, IPC wiring |
| `preload.js`, `renderer.js`, `index.html`, `styles.css` | Main window UI |
| `account/auth.js` | Sign-in, Graph mail, To Do and calendar calls |
| `azure/` | Local copy of the Entra ID app registration and manifest |
| `service/assistant.js` | Gemini assistant, tools and transcription IPC |
| `service/bing.js` | Bing web, image and news search |
| `service/weather.js` | Current weather from wttr.in |
| `service/open-app.js` | Opening Windows apps, sites and URIs |
| `voice-bar/` | Compact "Hey Cortana" voice bar |
| `win32/` | Native Windows calls: tray popup menu and window animation control |
| `assets/` | Icons and service logos |
| `.github/workflows/ci.yml` | Tests, typecheck, build and entry-point verification |
| `vite/` | Vite build and dev server config |
| `tsconfig.json` | TypeScript check config |
| `test/` | `npm test` checks |
| `reports/` | Diagnostic report collector |

## Known issues

- `wake-word.ps1` is referenced by `main.js` but is missing from the project, so the wake-word
  setting currently cannot start its listener.
- The previous Gemini key was committed before secrets were moved to `config.local.json`.
  Revoke that key in Google AI Studio and replace it with a new one in your local config.
- Native install scripts (`electron`, `koffi`) may need approval before first run in this
  environment.

Run `powershell -ExecutionPolicy Bypass -File .\reports\collect.ps1` to generate a diagnostic
report before filing an issue.
