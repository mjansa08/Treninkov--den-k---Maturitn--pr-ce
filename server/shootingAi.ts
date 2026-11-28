import {
  buildShootingSheetPrompt,
  GEMINI_VISION_MODELS,
} from '../src/utils/shootingAi';

export interface ServerShootingAnalyzeParams {
  imageDataUrl: string;
  athleteName: string;
  apiKey?: string;
}

export async function analyzeShootingSheetOnServer(
  params: ServerShootingAnalyzeParams
): Promise<{
  ok: boolean;
  code?: string;
  error?: string;
  modelUsed?: string;
  result?: unknown;
}> {
  const apiKey = (params.apiKey || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      code: 'MISSING_API_KEY',
      error:
        'Na serveru není nastavený GEMINI_API_KEY. Zadej Gemini API klíč v panelu AI Střelba nebo ho přidej do souboru .env.',
    };
  }

  const cleanName = (params.athleteName || '').trim();
  if (!cleanName) {
    return { ok: false, error: 'Zadej jméno závodníka, kterého má AI najít.' };
  }

  const match = (params.imageDataUrl || '').match(
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
  );
  if (!match) {
    return { ok: false, error: 'Chybí nebo je neplatná fotka (očekáván JPG/PNG).' };
  }

  const mimeType = match[1];
  const base64Data = match[2];
  const prompt = buildShootingSheetPrompt(cleanName);

  let lastErr = 'Nepodařilo se spojit s Gemini AI.';

  for (const model of GEMINI_VISION_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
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
        const data = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('') || '{}';
        const cleaned = rawText
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const parsed = JSON.parse(cleaned || '{}');
        return { ok: true, modelUsed: model, result: parsed };
      }

      let apiErr = '';
      try {
        const errBody = (await response.json()) as {
          error?: { message?: string };
        };
        apiErr = errBody?.error?.message || '';
      } catch {}

      if (response.status === 404 || response.status === 429) {
        lastErr = apiErr || `Model ${model} nedostupný (${response.status}).`;
        continue;
      }
      if (apiErr.toLowerCase().includes('model')) {
        lastErr = apiErr;
        continue;
      }
      return {
        ok: false,
        error: apiErr || `Chyba Gemini API (${response.status}).`,
      };
    } catch (err) {
      lastErr =
        err instanceof Error ? err.message : 'Chyba při komunikaci s Gemini API.';
    }
  }

  return { ok: false, error: lastErr };
}
