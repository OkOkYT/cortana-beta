const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('all app entry points exist', () => {
  const required = [
    'main.js', 'preload.js', 'renderer.js', 'index.html', 'styles.css',
    'account/auth.js', 'service/assistant.js', 'service/bing.js',
    'service/weather.js', 'service/open-app.js',
    'voice-bar/voice-bar.html', 'voice-bar/voice-bar.js', 'voice-bar/voice-bar-preload.js',
    'win32/tray-menu.js', 'win32/window.js',
    'vite/vite.config.mjs', 'tsconfig.json', '.github/workflows/ci.yml',
    'azure/README.md', 'azure/app-registration.json', 'azure/manifest.json',
    'LICENSE',
    '.gemini/settings.json', '.gemini/README.md',
  ];
  for (const file of required) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
  }
});

test('package.json defines the requested scripts', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const name of ['test', 'dev', 'build', 'typecheck', 'start']) {
    assert.equal(typeof pkg.scripts[name], 'string', `npm run ${name} is missing`);
  }
});

test('all project JavaScript files pass node --check', () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') return [];
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.js') ? [full] : [];
  });
  const files = walk(root);
  assert.ok(files.length > 0);
  for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
});

test('Gemini key is read from the environment, not embedded in source', () => {
  const source = read('service/assistant.js');
  assert.match(source, /process\.env\.GEMINI_API_KEY/);
  assert.doesNotMatch(source, /AQ\.Ab8RN6I[A-Za-z0-9_-]+/);
  assert.match(read('.gitignore'), /config\.local\.json/);
});

test('Azure registration matches the app client ID', () => {
  const config = JSON.parse(read('azure/app-registration.json'));
  const auth = read('account/auth.js');
  assert.match(auth, new RegExp(config.applicationId));
  assert.ok(config.redirectUris.some((uri) => uri.includes(config.applicationId)));
  assert.ok(config.publicClient && config.allowPublicClientFlows);
});

test('Gemini settings are used by the assistant', () => {
  const settings = JSON.parse(read('.gemini/settings.json'));
  const source = read('service/assistant.js');
  assert.match(source, /['"]\.gemini['"],\s*['"]settings\.json['"]/);
  assert.match(source, /geminiConfig\.baseUrl/);
  assert.match(source, /geminiConfig\.model/);
  assert.match(source, /geminiConfig\.timeoutMs/);
  assert.match(settings.baseUrl, /^https:\/\//);
});

test('Vite builds both app pages', () => {
  const config = read('vite/vite.config.mjs');
  for (const page of ['index.html', 'voice-bar/voice-bar.html']) {
    assert.ok(config.includes(page), `${page} is not a Vite input`);
  }
  assert.match(config, /outDir:\s*'dist'/);

  const source = read('win32/tray-menu.js');
  assert.match(source, /TrackPopupMenuEx/);
  assert.match(source, /AppendMenuW/);
  assert.doesNotMatch(read('main.js'), /tray-menu\.html/);
  assert.ok(!fs.existsSync(path.join(root, 'tray')));
});
