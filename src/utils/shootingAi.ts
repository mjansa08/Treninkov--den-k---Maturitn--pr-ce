import {
  ShootingBout,
  ShootingIntensity,
  ShootingPosition,
} from '../types/training';
import {
  parseBoutTimes,
  parseClockHours,
  SHOOTING_INTENSITY_OPTIONS,
} from './shootingUtils';

export const GEMINI_VISION_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
] as const;

const VALID_INTENSITY_SET = new Set<string>(
  SHOOTING_INTENSITY_OPTIONS.map((o) => o.id)
);

export interface ShootingAiResult {
  found: boolean;
  athleteFound: string;
  availableNames: string[];
  sheetIntensity: ShootingIntensity | '';
  bouts: ShootingBout[];
  modelUsed?: string;
}

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      'Pro skutečné rozpoznání fotky zadej svůj bezplatný Gemini API klíč (stačí jednou, uloží se v prohlížeči) nebo ho přidej do .env jako GEMINI_API_KEY.'
    );
    this.name = 'MissingApiKeyError';
  }
}

export function buildShootingSheetPrompt(athleteName: string): string {
  const cleanName = athleteName.trim();
  return `Jsi expertní biatlonový trenér a OCR asistent. Analyzuješ fotku tištěného nebo ručně psaného českého biatlonového střeleckého záznamu (tabulky).

JAK VYPADÁ BIATLONOVÝ STŘELECKÝ LIST:
1. V hlavičce nad tabulkou může být datum, název tréninku a INTENZITA zatížení (např. "KXT VÝJEZDY I4", "I3", "I5", "Klid", "VOL", "I1", "I2", "I5+", "I6").
2. V levém sloupci tabulky jsou jména závodníků (např. Luky, Štěpán, Pepa, Róza, Ella, Kačka...).
3. Hned vedle jména každého závodníka jsou DVA vodorovné řádky, které patří tomuto jednomu závodníkovi:
   - horní řádek označený "L" = Ležka (střelba vleže)
   - dolní řádek označený "S" = Stojka (střelba vstoje)
4. Nahoře v záhlaví tabulky jsou očíslované sloupce položek: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12...
   Čti vyplněné buňky pro hledaného závodníka PŘESNĚ V POŘADÍ SLOUPCŮ ZLEVA DOPRAVA (1, 2, 3, ...). V jednom sloupci bývá vyplněný buď řádek L, nebo řádek S (pokud jsou oba, zapiš nejdřív L, pak S).
5. CO JE UVNITŘ JEDNÉ VYPLNĚNÉ BUŇKY:
   a) VELKÉ HLAVNÍ ČÍSLO = výsledek střelby = počet chyb / minutých ran (vždy JEDNO celé číslo 0 až 5).
      - Pokud je původní číslo přeškrtnuté a vedle něj je napsané opravené číslo (např. přeškrtnutá 1 a vedle 0), použij OPRAVENÉ platné číslo.
   b) MALÁ ČÍSLA NAHOŘE / VPRAVO NAHOŘE NAD VÝSLEDKEM (horní index) = kde byly netrefené rány na ciferníku hodin (hodiny 1 až 12).
      - VELMI DŮLEŽITÉ: Malé číslo vpravo nahoře vedle velkého čísla NIKDY nespojuj do dvojciferného čísla!
        Příklady:
        * velké "1" s malým "5" nahoře (1⁵) => misses: 1, clockPositions: "5" (NIKDY 15!)
        * velké "1" s malým "2" nahoře (1²) => misses: 1, clockPositions: "2"
        * velké "1" s malým "7" nahoře (1⁷) => misses: 1, clockPositions: "7"
        * velké "1" s malým "9" nahoře (1⁹) => misses: 1, clockPositions: "9"
        * velké "1" s malým "1" nahoře (1¹) => misses: 1, clockPositions: "1"
        * velké "2" s malým "3/10" nebo "3,10" nahoře => misses: 2, clockPositions: "3, 10" (POZOR: "3/10" v horním indexu nad dvojkou jsou DVĚ HODINY 3 a 10, NIKOLIV čas střelby!)
        * velké "4" s malými čísly "5, 11, 6, 2" nahoře => misses: 4, clockPositions: "5, 11, 6, 2"
      - Pokud je výsledek 0 nebo u výsledku nejsou žádné hodiny napsané, vrať clockPositions: "".
   c) ČASY PRVNÍ A POSLEDNÍ RÁNY ("firstShotTime"):
      - Časy jsou v buňce zapsané VÝHRADNĚ vedle nebo pod výsledkem jako DVĚ ČÍSLA S LOMÍTKEM (první rána / poslední rána v sekundách), např. "14/28", "12/25", "21/32", "13.5/27". První číslo bývá cca 8–35 s, druhé číslo bývá větší než první (cca 16–70 s).
      - KRITICKÉ PRAVIDLO: Pokud v buňce ŽÁDNÉ ČASY S LOMÍTKEM NEJSOU NAPSANÉ, MUSÍ být "firstShotTime": "" (PRÁZDNÝ ŘETĚZEC)! NIKDY si časy nevymýšlej, nedoplňuj ani neodhaduj!
6. KRITICKÉ PRAVIDLO — IGNORUJ PROSVÍTAJÍCÍ ZRCADLOVÝ TEXT Z DRUHÉ STRANY PAPÍRU!
   Papír bývá tenký a z rubové strany prosvítají světlejší zrcadlově převrácené znaky (např. obrácené "X", "21/32", zrcadlová písmena). Tyto zrcadlové/prosvítající stopy v prázdných sloupcích ÚPLNĚ IGNORUJ! Čti jen ostrý, správně orientovaný rukopis na přední straně listu.

TVŮJ ÚKOL:
1. Nejdříve vypiš všechna čitelná jména závodníků v levém sloupci na přední straně listu do pole "availableNames".
2. Najdi řádkový blok (L + S) pro hledané jméno: "${cleanName}" (toleruj velikost písmen, zdrobněliny a českou diakritiku, např. "Stepan" = "Štěpán", "Roza" = "Róza", "Kacka" = "Kačka").
3. Pokud jméno "${cleanName}" na listu VŮBEC NENÍ, nastav "found": false, "athleteFound": "" a "bouts": [] — NIKDY neopisuj jiného závodníka!
4. Pokud jméno najdeš, přečti pečlivě každou vyplněnou položku zleva doprava (sloupec 1, 2, 3...) pro L i S. Zjisti také intenzitu z hlavičky listu ("sheetIntensity": jedna z hodnot "KLID","VOLNA","I1","I2","I3","I4","I5","I5+","I6", nebo "" pokud nikde není napsaná).

Vrať POUZE validní JSON objekt přesně v tomto tvaru:
{
  "found": true,
  "athleteFound": "Luky",
  "availableNames": ["Luky", "Štěpán", "Pepa", "Róza", "Ella", "Kačka"],
  "sheetIntensity": "I4",
  "bouts": [
    {
      "column": 1,
      "position": "L",
      "misses": 4,
      "clockPositions": "",
      "firstShotTime": "",
      "intensity": "I4"
    }
  ]
}`;
}

function sanitizeIntensity(raw: unknown): ShootingIntensity | '' {
  if (typeof raw !== 'string') return '';
  const up = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (up === 'VOL') return 'VOLNA';
  if (VALID_INTENSITY_SET.has(up)) return up as ShootingIntensity;
  return '';
}

/**
 * Přísná validace času střelby:
 * Akceptuje POUZE skutečný zápis s lomítkem "první/poslední" (např. 12/34, 14.5/28)
 * s reálnými biatlonovými hodnotami (1. rána >= 5 s, poslední > první a >= 12 s).
 * Zabraňuje záměně horních indexů hodin (např. "3/10") nebo vymyšlených hodnot za čas!
 */
function sanitizeSlashShotTime(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\\/g, '/').replace(/\s+/g, '');
  if (!trimmed.includes('/')) return '';
  const { firstShotSec, lastShotSec } = parseBoutTimes(trimmed);
  if (firstShotSec === null || lastShotSec === null) return '';
  if (firstShotSec < 5 || lastShotSec < 12 || lastShotSec <= firstShotSec) {
    return '';
  }
  const fStr = Number.isInteger(firstShotSec)
    ? String(firstShotSec)
    : String(firstShotSec);
  const lStr = Number.isInteger(lastShotSec)
    ? String(lastShotSec)
    : String(lastShotSec);
  return `${fStr}/${lStr}`;
}

export function sanitizeShootingAiPayload(
  rawObj: unknown,
  fallbackName: string,
  modelUsed?: string
): ShootingAiResult {
  const obj =
    rawObj && typeof rawObj === 'object'
      ? (rawObj as Record<string, unknown>)
      : {};

  const availableNames = Array.isArray(obj.availableNames)
    ? obj.availableNames
        .map((n) => (typeof n === 'string' ? n.trim() : ''))
        .filter(Boolean)
    : [];

  const sheetIntensity = sanitizeIntensity(obj.sheetIntensity);
  const rawBouts = Array.isArray(obj.bouts) ? obj.bouts : [];
  const foundFlag = obj.found !== false && rawBouts.length > 0;

  const bouts: ShootingBout[] = rawBouts
    .filter(
      (b): b is Record<string, unknown> => Boolean(b && typeof b === 'object')
    )
    .sort((a, b) => {
      const ca = Number(a.column) || 0;
      const cb = Number(b.column) || 0;
      if (ca !== cb) return ca - cb;
      const pa = String(a.position || 'L').toUpperCase() === 'S' ? 1 : 0;
      const pb = String(b.position || 'L').toUpperCase() === 'S' ? 1 : 0;
      return pa - pb;
    })
    .map((b, idx) => {
      const pos: ShootingPosition =
        String(b.position || 'L').trim().toUpperCase() === 'S' ? 'S' : 'L';
      const rawMiss = Number(b.misses);
      const misses: number | '' = Number.isNaN(rawMiss)
        ? ''
        : Math.max(0, Math.min(5, Math.round(rawMiss)));

      const hours =
        misses === 0
          ? []
          : parseClockHours(
              typeof b.clockPositions === 'string' ? b.clockPositions : ''
            );
      const clockPositions = hours.join(', ');

      const firstShotTime = sanitizeSlashShotTime(
        b.firstShotTime ?? b.time ?? ''
      );

      const boutIntensity = sanitizeIntensity(b.intensity) || sheetIntensity;

      return {
        id: idx + 1,
        position: pos,
        intensity: boutIntensity,
        misses,
        clockPositions,
        firstShotTime,
      };
    });

  const athleteFound =
    typeof obj.athleteFound === 'string' && obj.athleteFound.trim()
      ? obj.athleteFound.trim()
      : foundFlag
      ? fallbackName.trim()
      : '';

  return {
    found: foundFlag && bouts.length > 0,
    athleteFound,
    availableNames,
    sheetIntensity,
    bouts: foundFlag ? bouts : [],
    modelUsed,
  };
}

/**
 * Zmenší fotku z mobilu na max. 1600 px a automaticky zapeče EXIF otočení,
 * aby bylo OCR rychlé, spolehlivé a ostré i pro malé ručně psané indexy.
 */
export async function prepareImageDataUrlForAi(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Nepodařilo se načíst obrázek.'));
    reader.onload = () => {
      const originalDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(originalDataUrl);
      img.onload = () => {
        try {
          const maxSide = 1600;
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            const scale = maxSide / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(originalDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const jpegUrl = canvas.toDataURL('image/jpeg', 0.9);
          resolve(jpegUrl);
        } catch {
          resolve(originalDataUrl);
        }
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function parseJsonFromGeminiText(rawText: string): unknown {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}');
}

async function callGeminiDirectFromBrowser(
  imageDataUrl: string,
  athleteName: string,
  apiKey: string
): Promise<ShootingAiResult> {
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Neplatný formát obrázku. Vlož prosím JPG nebo PNG fotku.');
  }
  const mimeType = match[1];
  const base64Data = match[2];
  const prompt = buildShootingSheetPrompt(athleteName);

  let lastErrorMsg = 'Nepodařilo se spojit s Gemini AI.';

  for (const model of GEMINI_VISION_MODELS) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    );

    if (response.ok) {
      const data = await response.json();
      const rawText =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('') || '{}';
      const parsed = parseJsonFromGeminiText(rawText);
      return sanitizeShootingAiPayload(parsed, athleteName, model);
    }

    let apiErrMessage = '';
    try {
      const errBody = await response.json();
      apiErrMessage = errBody?.error?.message || '';
    } catch {}

    // Pokud je problém s konkrétním modelem (404 / model nedostupný), zkus další model
    if (response.status === 404) {
      lastErrorMsg = apiErrMessage || `Model ${model} není dostupný.`;
      continue;
    }

    if (response.status === 400 || response.status === 401 || response.status === 403) {
      if (apiErrMessage.toLowerCase().includes('api key')) {
        throw new Error(
          'Neplatný Gemini API klíč. Zkontroluj klíč z Google AI Studio (aistudio.google.com/apikey).'
        );
      }
      // 403 kvůli omezení modelu -> zkus další model
      if (apiErrMessage.toLowerCase().includes('model')) {
        lastErrorMsg = apiErrMessage;
        continue;
      }
      throw new Error(apiErrMessage || 'Gemini API zamítlo požadavek. Zkontroluj API klíč.');
    }

    if (response.status === 429) {
      lastErrorMsg = 'Překročen limit požadavků Gemini API. Zkus to prosím za chvíli.';
      continue;
    }

    lastErrorMsg = apiErrMessage || `Chyba Gemini API (${response.status}).`;
  }

  throw new Error(lastErrorMsg);
}

/**
 * Analyzuje fotku biatlonového střeleckého listu:
 * 1) Pokud běží přes Vite server (/api/shooting/analyze) a není zadán ruční klíč v prohlížeči,
 *    zkusí serverový endpoint (používá GEMINI_API_KEY z .env).
 * 2) Jinak použije přímo klíč zadaný v prohlížeči.
 * 3) NIKDY si nevymýšlí falešná data — pokud klíč chybí, vyhodí MissingApiKeyError.
 */
export async function analyzeShootingSheetPhoto(params: {
  imageDataUrl: string;
  athleteName: string;
  browserApiKey: string;
}): Promise<ShootingAiResult> {
  const { imageDataUrl, athleteName, browserApiKey } = params;
  const cleanName = athleteName.trim();
  if (!cleanName) {
    throw new Error('Zadej prosím jméno závodníka, kterého má AI na fotce najít.');
  }
  if (!imageDataUrl) {
    throw new Error('Nejprve vlož fotku střeleckého listu.');
  }

  const trimmedKey = browserApiKey.trim();

  // Pokud uživatel vložil klíč v prohlížeči, volej rovnou Gemini Vision API
  if (trimmedKey) {
    return callGeminiDirectFromBrowser(imageDataUrl, cleanName, trimmedKey);
  }

  // Pokud aplikace běží přes HTTP server (Vite dev / preview), zkus backend /api/shooting/analyze
  if (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ) {
    try {
      const resp = await fetch('/api/shooting/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          athleteName: cleanName,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await resp.json();
        if (resp.ok && body?.ok && body?.result) {
          return sanitizeShootingAiPayload(
            body.result,
            cleanName,
            body.modelUsed
          );
        }
        if (body?.code === 'MISSING_API_KEY') {
          throw new MissingApiKeyError();
        }
        if (body?.error) {
          throw new Error(body.error);
        }
      }
    } catch (err) {
      if (err instanceof MissingApiKeyError) throw err;
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }
  }

  throw new MissingApiKeyError();
}
