# Diagnostic reports

This folder is for troubleshooting Cortana Beta. Run the collector before reporting a
problem and attach the text file it creates — it shows the app version, Windows version,
and which app files are present, without including your account details or tokens.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\reports\collect.ps1
```

The script writes `reports\diagnostics-YYYYMMDD-HHMMSS.txt`. Do not commit these text
files (they are gitignored).

If the problem involves sign-in, include only the error message shown in Cortana — never
paste tokens, session files, or the contents of `session.json`.
