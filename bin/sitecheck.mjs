#!/usr/bin/env node
// sitecheck: how AI agents see a website (lib/sitecheck.mjs). `npx github:commonsquare/sitecheck help`.
import { main } from '../lib/sitecheck.mjs';

process.exitCode = await main(process.argv.slice(2));
