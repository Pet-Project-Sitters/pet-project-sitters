import { createReadStream, createWriteStream, rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

const dataFile = new URL('./data/places.sqlite.gz', import.meta.url);
let openingCatalog;

async function openCatalog() {
  const directory = await mkdtemp(join(tmpdir(), 'sitters-catalog-'));
  const filename = join(directory, 'places.sqlite');
  try {
    await pipeline(createReadStream(dataFile), createGunzip(), createWriteStream(filename));
    const db = new DatabaseSync(filename, { readOnly: true });
    const byId = db.prepare('SELECT id, label FROM places WHERE id = ?');
    const search = db.prepare(`
      SELECT places.id, places.label
      FROM place_names
      JOIN places ON places.id = place_names.place_id
      WHERE place_names.key >= ? AND place_names.key < ? AND instr(places.key, ?)
      GROUP BY places.id
      -- Within exact matches, prefer the displayed city name over an alias.
      ORDER BY MAX(place_names.key = ?) DESC, instr(places.key, ? || ', ') = 1 DESC,
               places.population DESC, places.id
      LIMIT 8
    `);
    process.once('exit', () => {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    });
    return { byId, search };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function catalog() {
  openingCatalog ??= openCatalog().catch(error => {
    openingCatalog = undefined;
    throw error;
  });
  return openingCatalog;
}

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

export async function placeById(id) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const { byId } = await catalog();
  return byId.get(id) ?? null;
}

export async function searchPlaces(text) {
  if (text.length > 100) return [];
  const [query, ...qualifiers] = normalize(text).split(',').map(part => part.trim());
  if (query.length < 2) return [];
  const { search } = await catalog();
  return search.all(query, query + '\u{10ffff}', qualifiers.filter(Boolean).join(', '), query, query);
}
