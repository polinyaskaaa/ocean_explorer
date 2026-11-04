/**
 * Збирає реальні фото мешканців з Wikimedia Commons у prisma/creature-photos.json.
 *
 *   npx tsx scripts/collect-photos.ts            — лише для видів, яких ще немає у файлі
 *   npx tsx scripts/collect-photos.ts --refresh  — усі заново
 *
 * Береться стаття англійської Вікіпедії за латинською назвою, з неї — фотографії
 * (лише JPEG: схеми й карти ареалу там у SVG/PNG). Для кожної зберігаються мініатюра,
 * автор і ліцензія, бо CC-ліцензії вимагають зазначати авторство.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { seedCreatures } from '../prisma/seed-data';

const OUT = path.resolve(__dirname, '../prisma/creature-photos.json');
const PER_CREATURE = 3;
const THUMB_WIDTH = 960;
const HEADERS = { 'User-Agent': 'deep-ocean-explorer-photo-collector/1.0 (educational project)' };

/** Файли, які явно не є фотографією живої тварини. */
const SKIP = /(range|map|distribution|size|comparison|skeleton|skull|skel|diagram|drawing|illustration|plate|stamp|coin|logo|x-ray|fossil|embryo|egg|beak|tusk|brain|\bdead\b|specimen|figure|planche|tafel|naturgeschichte|systema|medusen|mintern)/i;

/**
 * Відібрані вручну кадри, що пройшли фільтр назв, але не годяться для картки:
 * скелети, зуби, гравюри, мертві тварини на палубі тощо.
 */
const BLOCKED = new Set([
  'File:Tursiops_truncatus_(Atlantic_bottlenose_dolphin)_7_(30839923660).jpg',
  'File:Evolution_of_the_great_white_shark.jpg',
  'File:Molalavdj.jpg',
  'File:Myctophum_punctatum1.jpg',
  'File:Psychrolutes_marcidus.jpg',
  'File:Giant_squid_Ranheim.jpg',
  'File:Giant_squid_tentacle_club.jpg',
  'File:A_piece_of_sperm_whale_skin_with_Giant_Squid_sucker_scars.JPG',
  'File:Pottwalkelett.jpg',
  'File:Vampyroteuthis_infernalis_dorsal_view.jpg',
  'File:Vampylarge.JPG',
  'File:Orcinus_citoniensis.JPG',
  'File:Larval_stage_of_bluefin_tuna.jpg',
  'File:Large_bluefin_tuna_on_deck.jpg',
  'File:Eurypharynx_pelecanoides.jpg',
  'File:Eurypharynx_pelecanoides_SI.jpg',
  'File:Arctic_Jaws.jpg',
  'File:Scotoplanes_globosa.jpg',
  'File:Bathypterois_grallator.jpg',
  'File:Aptenodytes_forsteri_(1).jpg',
  'File:Narwhal_x_Beluga.jpg',
  'File:Boreogadus_saida.jpg',
  'File:Frozen_comercial_block.JPG',
  'File:Myctophum_punctatum.jpg',
  'File:Architeuthis_sanctipauli_in_National_Museum_of_Natural_Science,_Taichung,_Taiwan.JPG',
  'File:Sperm_whale_tooth.jpg',
  'File:Vampyroteuthis1.jpg',
  'File:MelanocetusJohnsoniiFord.jpg',
  'File:Exocoetus_volitans.jpg',
  'File:Tuna_on_Marseille_fish_market.jpg',
  'File:Chauliodus_sloani_Gervais.jpg',
  'File:Chauliodus_sloani.jpg',
  'File:Zugmayer1912_Planche_IV.JPG',
  'File:Hakarl_near_Bjarnahöfn_in_Iceland.JPG',
  'File:Scotoplanes_globosa_(USNM_E16248)_001.jpeg',
  'File:Squelette_Delphinapterus_leucas_rdl.jpg',
  'File:Dirk_Claesen_-_Sperm_Whale.jpg',
  'File:Eurypharynx2.jpg',
  'File:Scotoplanes_globosa1.jpg',
  'File:Exocoetus_evolans_Mintern_120.jpg',
  'File:Sperm_whale_phonic_lips_(NASA).jpg',
  'File:Exocoetus_volitans_à_Porto_Alegre_(São_Tomé)_(1).jpg',
  'File:FMIB_42411_Exocoetus_volitans_Linnaeus;_After_Jordan_&_Evermann.jpeg',
  'File:Grand_croc_petit_fil_(Chauliodus_sloani)_de_Méditerranée_(Ifremer_00676-78846_-_31633).jpg',
  'File:Grand_croc_petit_fil_(Chauliodus_sloani)_de_Méditerranée_(Ifremer_00676-78846_-_31631).jpg',
  'File:Atolla_wyvillei_2.jpg',
]);

const isPhoto = (title: string) => /\.jpe?g$/i.test(title) && !SKIP.test(title) && !BLOCKED.has(title.replace(/ /g, '_'));

export interface CreaturePhoto {
  url: string;
  author: string;
  license: string;
  sourceUrl: string;
}

function stripHtml(value: string) {
  return value.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wikimedia обмежує частоту запитів: між ними пауза, на 429 — повтор із наростанням. */
async function json<T>(url: string): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(1200);
    const res = await fetch(url, { headers: HEADERS });
    if (res.status === 429 && attempt < 4) {
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json() as Promise<T>;
  }
}

async function photoFiles(latinName: string): Promise<string[]> {
  const title = encodeURIComponent(latinName.replace(/ /g, '_'));
  const media = await json<{ items: { title: string; type: string }[] }>(
    `https://en.wikipedia.org/api/rest_v1/page/media-list/${title}?redirect=true`,
  ).catch(() => ({ items: [] }));
  const files = media.items.filter((item) => item.type === 'image' && isPhoto(item.title)).map((item) => item.title);
  if (files.length >= PER_CREATURE) return files.slice(0, PER_CREATURE);

  // У статті замало фото — добираємо пошуком по самому Commons.
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    list: 'search',
    srnamespace: '6',
    srlimit: '20',
    srsearch: `"${latinName}" filetype:bitmap`,
  });
  const search = await json<{ query: { search: { title: string }[] } }>(`https://commons.wikimedia.org/w/api.php?${params}`);
  for (const hit of search.query.search) {
    const file = hit.title.replace(/ /g, '_');
    if (files.length >= PER_CREATURE) break;
    if (isPhoto(file) && !files.includes(file)) files.push(file);
  }
  return files;
}

async function describe(files: string[]): Promise<CreaturePhoto[]> {
  if (!files.length) return [];
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(THUMB_WIDTH),
    titles: files.join('|'),
  });
  type Info = {
    thumburl: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string }>;
  };
  const data = await json<{ query: { pages: Record<string, { title: string; imageinfo?: Info[] }> } }>(
    `https://commons.wikimedia.org/w/api.php?${params}`,
  );

  const byTitle = new Map(Object.values(data.query.pages).map((page) => [page.title, page.imageinfo?.[0]]));
  return files.flatMap((file) => {
    const info = byTitle.get(file.replace(/_/g, ' ')) ?? byTitle.get(file);
    if (!info) return [];
    const meta = info.extmetadata ?? {};
    return [
      {
        url: info.thumburl,
        author: stripHtml(meta.Artist?.value ?? 'невідомий автор') || 'невідомий автор',
        license: stripHtml(meta.LicenseShortName?.value ?? 'Wikimedia Commons'),
        sourceUrl: info.descriptionurl,
      },
    ];
  });
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const existing: Record<string, CreaturePhoto[]> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  const result: Record<string, CreaturePhoto[]> = {};

  for (const creature of seedCreatures) {
    const key = creature.latinName;
    if (!refresh && existing[key]?.length) {
      result[key] = existing[key];
      continue;
    }
    try {
      result[key] = await describe(await photoFiles(key));
      console.log(`${creature.name}: ${result[key].length}`);
    } catch (err) {
      console.warn(`${creature.name}: не вдалося (${(err as Error).message})`);
      result[key] = existing[key] ?? [];
    }
  }

  writeFileSync(OUT, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
}

void main();
