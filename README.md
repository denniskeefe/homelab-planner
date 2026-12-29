# Homelab Planner

List the old computers and devices around your house and see which homelabs you can build with them.

For each of nine scenarios, the app shows which device should do which job, what to check first, what's missing, how to build it, and what it costs to run.

It's a static site. There is no server code, account or API key, so hosting it costs nothing in AI credit.

## How it works

**Specs** can come from four places:

1. **Built-in catalog.** Common models fill in instantly from [`src/data/catalog.json`](src/data/catalog.json) and [`src/lib/catalog.ts`](src/lib/catalog.ts).
2. **The device itself.** You run a read-only command on the old computer and paste what it prints. This is the most accurate option, because it shows the memory and drives that are actually installed.
3. **Your own AI.** The app writes a question for any chatbot, and you paste the reply back.
4. **By hand.**

An optional serial number narrows down the build year for 12-character Apple serials (2010 to 2021) and common HP serials. For Dell, HP, Lenovo and Apple, the app also links to the manufacturer's own lookup page.

**Planning** is plain rule-based code in [`src/lib/planner.ts`](src/lib/planner.ts), not AI. The same devices always produce the same plans. Unknown specs show up as things to confirm.

**Privacy.** Your device list and serial numbers stay in your browser.

## Catalog accuracy

Most entries in `catalog.json` were collected by an AI model from web search results, then reviewed for obvious errors. The rest were written from general knowledge. None were checked against the manufacturer's spec sheet. Each describes one common version of a model that may have shipped in many. Corrections are welcome.

## Run it locally

Requires Node.js 22.18 or later.

```bash
npm install
npm run dev
```

## Add models to the catalog

This uses your own Vercel AI Gateway credit, at a little under $0.01 per model. Run `vercel link` and `vercel env pull` first, or set `AI_GATEWAY_API_KEY` in `.env.local`.

```bash
npm run catalog:add -- "Dell OptiPlex 3090" "HP EliteDesk 800 G8"
```

It stops after spending about $0.25. Use `--max-usd` to change that, and `--file` to read models from a text file. Run `npm test` and review the new entries before committing them.

## Tests

```bash
npm test
npm run lint
```

The tests run the "read it from the device" command for your operating system. GitHub Actions runs them on Windows, macOS and Linux.
