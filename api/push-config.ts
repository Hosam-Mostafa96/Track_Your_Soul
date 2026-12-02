import { getVapidPublicKey } from './_push.js';

export default function handler(_req: any, res: any) {
  try {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).json({ publicKey: getVapidPublicKey() });
  } catch {
    res.status(503).json({ error: 'push_not_configured' });
  }
}
