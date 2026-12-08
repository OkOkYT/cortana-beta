# Gemini

`settings.json` is read by `service/assistant.js`. It supplies `baseUrl`, `model`, and
`timeoutMs` for chat and transcription requests.

The key comes from `GEMINI_API_KEY` in `config.local.json` or the environment.
