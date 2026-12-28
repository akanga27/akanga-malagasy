import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const BITGET_BASE_URL = 'https://api.bitget.com';

const WHITELIST_COINS = new Set<string>([
  'BTC',
  'ETH',
  'SOL',
  'XRP',
  'DOGE',
  'ADA',
  'SUI',
  'LINK',
  'AVAX',
  'DOT',
  'NEAR',
  'ARB',
  'OP',
  'BCH',
  'LTC',
  'RENDER',
  'FIL',
  'ATOM',
  'APT',
  'TON',
]);

const ALLOWED_CROSS_PAIRS = new Set<string>(['ETHBTC', 'SOLBTC']);

function getBitgetCredentials(): {
  apiKey: string;
  secretKey: string;
  passphrase: string;
} | { missing: string[] } {
  const apiKey = (process.env.BITGET_API_KEY ?? '').trim();
  const secretKey = (process.env.BITGET_SECRET_KEY ?? '').trim();
  const passphrase = (process.env.BITGET_PASSPHRASE ?? '').trim();

  const missing: string[] = [];
  if (!apiKey) missing.push('BITGET_API_KEY');
  if (!secretKey) missing.push('BITGET_SECRET_KEY');
  if (!passphrase) missing.push('BITGET_PASSPHRASE');

  if (missing.length > 0) {
    return { missing };
  }
  return { apiKey, secretKey, passphrase };
}

function signBitgetRequest(
  secret: string,
  timestamp: string,
  method: string,
  requestPath: string,
  bodyString: string
): string {
  const prehash = `${timestamp}${method.toUpperCase()}${requestPath}${bodyString}`;
  return crypto.createHmac('sha256', secret).update(prehash).digest('base64');
}

function isAllowedSymbol(symbol: string): boolean {
  if (ALLOWED_CROSS_PAIRS.has(symbol)) return true;
  if (symbol.endsWith('USDT') && symbol.length > 4) {
    const base = symbol.slice(0, -4);
    return WHITELIST_COINS.has(base);
  }
  return false;
}

function verifySameOrigin(req: Request): boolean {
  const customHeader = req.get('x-requested-with');
  if (customHeader === 'akanga') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') ?? req.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

interface BitgetBalanceResult {
  configured: boolean;
  connected: boolean;
  soldeUsdt: number;
  availableUsdt: number;
  assetsCount: number;
  error: string | null;
  code?: string;
}

interface BitgetAssetItem {
  coin?: string;
  available?: string;
  frozen?: string;
  locked?: string;
}

interface BitgetTickerItem {
  symbol?: string;
  lastPr?: string;
}

async function loadBitgetPriceMap(
  tickersRes: globalThis.Response | null
): Promise<{ usdtPrices: Record<string, number>; usdcPrices: Record<string, number> }> {
  const usdtPrices: Record<string, number> = { USDT: 1 };
  const usdcPrices: Record<string, number> = {};
  if (tickersRes && tickersRes.ok) {
    try {
      const tickersJson = (await tickersRes.json()) as {
        code?: string;
        data?: BitgetTickerItem[];
      };
      if (tickersJson.code === '00000' && Array.isArray(tickersJson.data)) {
        for (const t of tickersJson.data) {
          const sym = typeof t.symbol === 'string' ? t.symbol : '';
          const last = Number(t.lastPr);
          if (!(last > 0)) continue;
          if (sym.endsWith('USDT') && sym.length > 4) {
            usdtPrices[sym.slice(0, -4)] = last;
          } else if (sym.endsWith('USDC') && sym.length > 4) {
            usdcPrices[sym.slice(0, -4)] = last;
          }
        }
      }
    } catch {
      // Keep USDT=1 fallback if ticker parse fails
    }
  }
  return { usdtPrices, usdcPrices };
}

async function signedBitgetGetV3(
  creds: { apiKey: string; secretKey: string; passphrase: string },
  path: '/api/v3/account/assets' | '/api/v3/account/balance'
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const apiKey = creds.apiKey.trim();
  const secretKey = creds.secretKey.trim();
  const passphrase = creds.passphrase.trim();

  const timestamp = String(Date.now());
  const method = 'GET';
  const body = '';
  const message = timestamp + method + path + body;
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(message, 'utf8')
    .digest('base64');

  const res = await fetch(`${BITGET_BASE_URL}${path}`, {
    method,
    headers: {
      'ACCESS-KEY': apiKey,
      'ACCESS-SIGN': signature,
      'ACCESS-PASSPHRASE': passphrase,
      'ACCESS-TIMESTAMP': timestamp,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });

  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    json = {};
  }

  return { ok: res.ok, status: res.status, json };
}

function parseV3BalancePayload(
  rawData: unknown,
  usdtPrices: Record<string, number>,
  usdcPrices: Record<string, number>
): { soldeUsdt: number; availableUsdt: number; assetsCount: number } {
  const usdcUsdtPrice = usdtPrices.USDC ?? 1;

  type V3AssetRow = {
    coin?: string;
    balance?: string;
    available?: string;
    locked?: string;
    frozen?: string;
    usdValue?: string;
    equity?: string;
  };

  let assetList: V3AssetRow[] = [];
  let reportedEquity = 0;

  if (Array.isArray(rawData)) {
    assetList = rawData as V3AssetRow[];
  } else if (rawData && typeof rawData === 'object') {
    const obj = rawData as {
      usdtEquity?: string;
      accountEquity?: string;
      assets?: V3AssetRow[];
      balances?: V3AssetRow[];
    };
    reportedEquity = Number(obj.usdtEquity) || Number(obj.accountEquity) || 0;
    if (Array.isArray(obj.assets)) {
      assetList = obj.assets;
    } else if (Array.isArray(obj.balances)) {
      assetList = obj.balances;
    }
  }

  let sumCoinsUsdt = 0;
  let availUsdt = 0;
  let count = 0;

  for (const item of assetList) {
    const coin = typeof item.coin === 'string' ? item.coin.toUpperCase() : '';
    if (!coin) continue;
    const avail = Number(item.available) || 0;
    const bal = Number(item.balance) || 0;
    const locked = (Number(item.locked) || 0) + (Number(item.frozen) || 0);
    const totalQty = Math.max(0, bal > 0 ? bal : avail + locked);
    const itemUsdValue = Number(item.usdValue) || 0;
    if (totalQty <= 0 && itemUsdValue <= 0) continue;

    count += 1;
    const priceUsdt =
      coin === 'USDT'
        ? 1
        : usdtPrices[coin] ?? (usdcPrices[coin] ? usdcPrices[coin] * usdcUsdtPrice : 0);

    if (priceUsdt > 0 && totalQty > 0) {
      sumCoinsUsdt += totalQty * priceUsdt;
    } else if (itemUsdValue > 0) {
      sumCoinsUsdt += itemUsdValue;
    }

    if (coin === 'USDT') {
      availUsdt += Math.max(0, avail);
    }
  }

  const finalSoldeUsdt = sumCoinsUsdt > 0 ? sumCoinsUsdt : Math.max(0, reportedEquity);
  return {
    soldeUsdt: Number.isFinite(finalSoldeUsdt) && finalSoldeUsdt >= 0 ? finalSoldeUsdt : 0,
    availableUsdt: Number.isFinite(availUsdt) && availUsdt >= 0 ? availUsdt : 0,
    assetsCount: count,
  };
}

/**
 * Fetches real Bitget Unified Account (UTA) balance strictly via V3:
 * 1) GET https://api.bitget.com/api/v3/account/assets
 * 2) If error (e.g. 40009), tries GET https://api.bitget.com/api/v3/account/balance
 * Zero V2 private account calls.
 */
async function getBalance(): Promise<BitgetBalanceResult> {
  const creds = getBitgetCredentials();
  if ('missing' in creds) {
    return {
      configured: false,
      connected: false,
      soldeUsdt: 0,
      availableUsdt: 0,
      assetsCount: 0,
      error: `CLÉ MANQUANTE (${creds.missing.join(', ')})`,
    };
  }

  try {
    const [assetsAttempt, tickersRes] = await Promise.all([
      signedBitgetGetV3(creds, '/api/v3/account/assets'),
      fetch(`${BITGET_BASE_URL}/api/v2/spot/market/tickers`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    if (assetsAttempt.ok && assetsAttempt.json.code === '00000') {
      const { usdtPrices, usdcPrices } = await loadBitgetPriceMap(tickersRes);
      const parsed = parseV3BalancePayload(assetsAttempt.json.data, usdtPrices, usdcPrices);
      return {
        configured: true,
        connected: true,
        soldeUsdt: parsed.soldeUsdt,
        availableUsdt: parsed.availableUsdt,
        assetsCount: parsed.assetsCount,
        error: null,
      };
    }

    // Fallback: try Bitget V3 /api/v3/account/balance with the exact same V3 signature formula
    const balanceAttempt = await signedBitgetGetV3(creds, '/api/v3/account/balance');

    if (balanceAttempt.ok && balanceAttempt.json.code === '00000') {
      const { usdtPrices, usdcPrices } = await loadBitgetPriceMap(tickersRes);
      const parsed = parseV3BalancePayload(balanceAttempt.json.data, usdtPrices, usdcPrices);
      return {
        configured: true,
        connected: true,
        soldeUsdt: parsed.soldeUsdt,
        availableUsdt: parsed.availableUsdt,
        assetsCount: parsed.assetsCount,
        error: null,
      };
    }

    const aCode =
      typeof assetsAttempt.json.code === 'string' ? assetsAttempt.json.code : undefined;
    const aMsg =
      typeof assetsAttempt.json.msg === 'string' && assetsAttempt.json.msg.trim().length > 0
        ? assetsAttempt.json.msg.trim()
        : `Erreur Bitget V3 assets HTTP ${assetsAttempt.status}`;
    const bCode =
      typeof balanceAttempt.json.code === 'string' ? balanceAttempt.json.code : undefined;
    const bMsg =
      typeof balanceAttempt.json.msg === 'string' && balanceAttempt.json.msg.trim().length > 0
        ? balanceAttempt.json.msg.trim()
        : `Erreur Bitget V3 balance HTTP ${balanceAttempt.status}`;

    const aLabel = aCode ? `${aMsg} (${aCode})` : aMsg;
    const bLabel = bCode ? `${bMsg} (${bCode})` : bMsg;
    const errorText =
      aLabel === bLabel ? aLabel : `assets: ${aLabel} | balance: ${bLabel}`;

    return {
      configured: true,
      connected: false,
      soldeUsdt: 0,
      availableUsdt: 0,
      assetsCount: 0,
      error: errorText,
      code: aCode ?? bCode,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connexion Bitget impossible';
    return {
      configured: true,
      connected: false,
      soldeUsdt: 0,
      availableUsdt: 0,
      assetsCount: 0,
      error: `Connexion Bitget impossible: ${msg}`,
    };
  }
}

async function callBitgetPrivate(
  method: 'GET' | 'POST',
  requestPath: string,
  bodyObj?: Record<string, string>
): Promise<{ status: number; data: Record<string, unknown> }> {
  const creds = getBitgetCredentials();
  if ('missing' in creds) {
    return {
      status: 400,
      data: {
        code: 'MISSING_KEYS',
        msg: `CLÉ MANQUANTE (${creds.missing.join(', ')})`,
      },
    };
  }

  const timestamp = Date.now().toString();
  const bodyString = bodyObj ? JSON.stringify(bodyObj) : '';
  const sign = signBitgetRequest(creds.secretKey, timestamp, method, requestPath, bodyString);

  const response = await fetch(`${BITGET_BASE_URL}${requestPath}`, {
    method,
    headers: {
      'ACCESS-KEY': creds.apiKey,
      'ACCESS-SIGN': sign,
      'ACCESS-TIMESTAMP': timestamp,
      'ACCESS-PASSPHRASE': creds.passphrase,
      'Content-Type': 'application/json',
      locale: 'en-US',
    },
    body: method === 'POST' ? bodyString : undefined,
    signal: AbortSignal.timeout(8000),
  });

  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, data: json };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Returns real Bitget total Spot balance converted to USDT, or the exact Bitget/missing-key error
  app.get('/api/bitget/account', async (_req: Request, res: Response) => {
    const result = await getBalance();
    res.status(200).json(result);
  });

  // Explicit connection test endpoint invoking the exact same getBalance() logic
  app.get('/api/bitget/test', async (_req: Request, res: Response) => {
    const result = await getBalance();
    res.status(200).json(result);
  });

  // Places a single REAL Bitget Spot MARKET order (only whitelisted symbols, never client-supplied URLs or limit orders)
  app.post('/api/bitget/order', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Requête refusée' });
      return;
    }

    const creds = getBitgetCredentials();
    if ('missing' in creds) {
      res.status(400).json({
        ok: false,
        error: `CLÉ MANQUANTE (${creds.missing.join(', ')})`,
      });
      return;
    }

    const body = req.body as {
      symbol?: unknown;
      side?: unknown;
      size?: unknown;
    };

    const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
    const side = body.side === 'buy' || body.side === 'sell' ? body.side : null;
    const rawSize = typeof body.size === 'number' ? body.size : Number(body.size);

    if (!isAllowedSymbol(symbol) || !side || !Number.isFinite(rawSize) || rawSize <= 0) {
      res.status(400).json({ ok: false, error: 'Paramètres d’ordre invalides' });
      return;
    }

    const sizeStr = rawSize.toFixed(8).replace(/\.?0+$/, '');

    try {
      const { status, data } = await callBitgetPrivate(
        'POST',
        '/api/v3/trade/place-order',
        {
          category: 'SPOT',
          symbol,
          side,
          orderType: 'market',
          qty: sizeStr,
        }
      );

      if (status >= 400 || data.code !== '00000') {
        const errCode = typeof data.code === 'string' ? data.code : undefined;
        const errMsg = typeof data.msg === 'string' ? data.msg : 'Ordre Bitget refusé';
        res.status(400).json({
          ok: false,
          error: errCode ? `${errMsg} (${errCode})` : errMsg,
        });
        return;
      }

      const orderData = data.data as { orderId?: string } | undefined;
      res.status(200).json({
        ok: true,
        orderId: orderData?.orderId ?? '',
        symbol,
        side,
        orderType: 'market',
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Erreur exécution Bitget',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AKANGA server listening on http://localhost:${PORT}`);
  });
}

void startServer();
