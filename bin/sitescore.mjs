#!/usr/bin/env node
// SiteScore: how AI agents see a website (lib/sitescore.mjs). `npx sitescore help`.
import { main } from '../lib/sitescore.mjs';

// A reader that stops early (`sitescore acme.com | head -2`) closes the pipe: not an error, and the exit code stands.
process.stdout.on('error', (e) => {
  if (e.code !== 'EPIPE') throw e;
});

process.exitCode = await main(process.argv.slice(2));
