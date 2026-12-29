# Homelab Planner

List the old computers and devices around your house and see which homelabs you can build with them.

For each of nine scenarios, the app shows which device should do which job, what to check first, what's missing, how to build it, and what it costs to run.

## How it works

**Device lookup** uses up to three sources:

1. **Serial number.** The browser decodes the build year from 12-character Apple serials (2010 to 2021) and common HP serials. For Dell, HP, Lenovo and Apple it also links to the manufacturer's own lookup page.
2. **Built-in catalog.** Common models fill in instantly at no cost. See [`src/lib/catalog.ts`](src/lib/catalog.ts).
3. **Web search.** For anything else, a model on Vercel AI Gateway searches the web, fills in the specs and lists the pages it searched.

A serial number alone doesn't reveal exact factory specs, because manufacturers don't offer that data through open APIs. Check memory and drives yourself, since those are often replaced.

**Planning** is plain rule-based code in [`src/lib/planner.ts`](src/lib/planner.ts), not AI. The same devices always produce the same plans. Unknown specs show up as things to confirm.

**Privacy.** Your device list and serial numbers stay in your browser. A web search sends only the model name, manufacturer and possible build years.

## Run it locally

Requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Everything except web search works with no setup. To turn on web search, set one of these:

- **Linked Vercel project:** run `vercel link`, then `vercel env pull`.
- **Any other host:** set `AI_GATEWAY_API_KEY` in `.env.local`.

The Vercel team needs a card on file for AI Gateway, even to use its free credit. A lookup with the default model cost about $0.007 in testing.

| Variable | Default | Purpose |
| --- | --- | --- |
| `LOOKUP_MODEL` | `openai/gpt-5-mini` | Any AI Gateway model that supports tools. The default works on the free tier |
| `LOOKUP_HOURLY_LIMIT` | `15` | Web searches per visitor per hour |
| `LOOKUP_DAILY_LIMIT` | `150` | Web searches per day across all visitors |

The limits are approximate: they are counted per region. Set an AI Gateway budget for a hard spending cap.

## Tests

```bash
npm test
npm run lint
```
