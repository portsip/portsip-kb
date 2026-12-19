# Contributing to PortSIP Knowledge Base (`portsip/portsip-kb`)

Welcome! This repository hosts the official PortSIP documentation built with **Docusaurus v3**.

## Prerequisites

- **Node.js 22+ LTS**
- **Git**
- **VS Code** (recommended — open this folder and accept the recommended extensions in `.vscode/extensions.json`)

## Local Preview in 3 Steps

```bash
git clone https://github.com/portsip/portsip-kb.git
cd portsip-kb
npm install
npm start
```

Your browser will open `http://localhost:3000/` with live hot-reload.

## Authoring Rules

1. **Preserve Existing URLs**: Never change a document's Frontmatter `slug:` unless approved — legacy URLs must stay intact for customers and search engines.
2. **YAML Frontmatter**: Quote titles that contain colons (e.g., `title: "Backup and Restore: An Essential Guide"`).
3. **Images**: Place screenshots under `static/img/<section>/` using lowercase hyphenated filenames (no spaces or parentheses) and keep image files compressed (< 500 KB).
4. **OpenAPI Specs**: Place official OpenAPI 3.1 JSON files in `static/openapi/vXX.X.json`.
5. **Security (Public Repo)**: Never commit API tokens, passwords, private keys, internal IPs, or customer phone numbers/emails.
6. **Verify Before PR**: Run `npm run typecheck && npm run build` locally to catch broken links, broken anchors, or duplicate routes before opening a Pull Request.
