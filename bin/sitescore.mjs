#!/usr/bin/env node
// SiteScore: how AI agents see a website (lib/sitescore.mjs). `npx sitescore help`.
import { main } from '../lib/sitescore.mjs';

process.exitCode = await main(process.argv.slice(2));
