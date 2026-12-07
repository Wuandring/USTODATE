# USTODATE Implementation Checklist

- [x] Step 1: Project scaffolding, `.gitignore`, dependencies, verify `node:sqlite` + FTS5 in Node & Electron
- [x] Step 2: Vendor and build `pnthuc/fit-hcmus-mcp` and verify MCP handshake
- [x] Step 3: Shared domain contracts, HCMUS constants, and IPC channel definitions
- [x] Step 4: SQLite storage, Vietnamese FTS5 Smart Search, Specification rules, Repository, DPAPI store + unit tests
- [x] Step 5: IngestionPipeline, PDF/DOCX/XLSX parsers, Gemini + Local Heuristic summarizers, Event Bus + unit tests
- [x] Step 6: 5 Source Connectors (FIT MCP, Web Feeds, Portal + GPA, Outlook, FB Extension HTTP Bridge) + Demo seed + tests
- [x] Step 7: Companion Chrome/Edge Manifest V3 Extension for FB Groups & Portal
- [x] Step 8: Electron Zero-Window Daemon lifecycle, Tray, Startup, Toast notifications, Preload API
- [x] Step 9: Bright Indie-Game Study Desk UI ("Bàn Học Nắng Sớm") + Locket Calendar + Card Stack + GPA/Schedule + Settings
- [x] Step 10: Full verification (`typecheck`, `test`, `build`, Playwright visual critique, `--hidden --smoke-test`), README, git commit
