import { fetchEvidenceDorostEvents } from '../../server/evidenceSync';

interface ServerlessReq {
  method?: string;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=300');

  try {
    const result = await fetchEvidenceDorostEvents({
      loginUrl: process.env.EVIDENCE_LOGIN_URL,
      eventsUrl: process.env.EVIDENCE_EVENTS_URL,
      username: process.env.EVIDENCE_USERNAME,
      password: process.env.EVIDENCE_PASSWORD,
      authMode: process.env.EVIDENCE_AUTH_MODE,
      detailBaseUrl: process.env.EVIDENCE_DETAIL_BASE_URL,
    });
    res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Nepodařilo se načíst události z evidence.biatlon.cz.';
    console.error('[Evidence Sync Serverless] Chyba:', message);
    res.status(502).json({ error: message });
  }
}
