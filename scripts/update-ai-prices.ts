/**
 * Refreshes the AI price list shipped with each release (a data file, loaded into the database on
 * start), from the models.dev catalog (MIT). Uses the same reduction and checks as the download
 * from Administration (src/ai/domain/ai-price-catalog-reduce.ts).
 *
 * Usage: npm run ai-prices:update [-- path-or-url]   (default: https://models.dev/api.json)
 * Writes src/ai/infrastructure/prices/ai-prices.json. Review the diff before committing.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  AI_PRICE_SOURCE,
  AiPriceListFile,
  pricedModelsPerProvider,
  reduceAiPriceList,
} from '../src/ai/domain/ai-price-catalog-reduce';

const OUTPUT = path.join(__dirname, '..', 'src', 'ai', 'infrastructure', 'prices', 'ai-prices.json');

async function load(source: string): Promise<unknown> {
  if (/^https?:\/\//.test(source)) {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`${source} answered ${response.status}`);
    return response.json();
  }
  return JSON.parse(fs.readFileSync(source, 'utf8'));
}

async function main() {
  const source = process.argv[2] ?? AI_PRICE_SOURCE.url;
  const previous = fs.existsSync(OUTPUT) ? (JSON.parse(fs.readFileSync(OUTPUT, 'utf8')) as AiPriceListFile) : undefined;
  const version = new Date().toISOString().slice(0, 10);
  const snapshot = reduceAiPriceList(await load(source), version, previous && pricedModelsPerProvider(previous));
  for (const [provider, models] of Object.entries(snapshot.providers)) console.log(`${provider}: ${Object.keys(models).length} priced models`);

  const file: AiPriceListFile = { source: AI_PRICE_SOURCE.name, url: AI_PRICE_SOURCE.url, licence: AI_PRICE_SOURCE.licence, ...snapshot };
  fs.writeFileSync(OUTPUT, `${JSON.stringify(file, null, 2)}\n`);
  console.log(`Written to ${path.relative(process.cwd(), OUTPUT)} (version ${version})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
