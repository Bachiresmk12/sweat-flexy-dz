import { getAllSettings } from './db.js';

let cachedSweatPrice = {
  priceUsd: 0.0065,
  source: 'fallback',
  updatedAt: 0
};

const CACHE_TTL_MS = 60 * 1000; // 1 minute cache

export async function getLiveSweatPriceUsd(forceRefresh = false) {
  const settings = getAllSettings();
  const override = parseFloat(settings.sweat_price_override);
  if (!Number.isNaN(override) && override > 0) {
    return {
      priceUsd: override,
      source: 'admin_override',
      updatedAt: new Date().toISOString()
    };
  }

  const now = Date.now();
  if (!forceRefresh && now - cachedSweatPrice.updatedAt < CACHE_TTL_MS && cachedSweatPrice.source === 'coingecko') {
    return {
      priceUsd: cachedSweatPrice.priceUsd,
      source: cachedSweatPrice.source,
      updatedAt: new Date(cachedSweatPrice.updatedAt).toISOString()
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=sweatcoin&vs_currencies=usd',
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      const usd = data?.sweatcoin?.usd;
      if (typeof usd === 'number' && usd > 0) {
        cachedSweatPrice = {
          priceUsd: usd,
          source: 'coingecko',
          updatedAt: now
        };
        return {
          priceUsd: usd,
          source: 'coingecko',
          updatedAt: new Date(now).toISOString()
        };
      }
    }
  } catch {
    // Fall back to cached or default price if network is offline or rate-limited
  }

  return {
    priceUsd: cachedSweatPrice.priceUsd,
    source: cachedSweatPrice.source,
    updatedAt: cachedSweatPrice.updatedAt
      ? new Date(cachedSweatPrice.updatedAt).toISOString()
      : new Date().toISOString()
  };
}

export async function calculateExchange(amountDzdInput) {
  const settings = getAllSettings();
  const minAmountDzd = parseFloat(settings.min_amount_dzd) || 100;
  const flexyFeeDzd = parseFloat(settings.flexy_fee_dzd) || 10;
  const platformFeeUsd = parseFloat(settings.platform_fee_usd) || 0.20;
  const usdToDzdRate = parseFloat(settings.usd_to_dzd) || 135;

  const amountDzd = Number(amountDzdInput);
  if (Number.isNaN(amountDzd) || amountDzd < minAmountDzd) {
    return {
      valid: false,
      error: `Minimum amount is ${minAmountDzd} DZD`,
      minAmountDzd
    };
  }

  const sweatInfo = await getLiveSweatPriceUsd();
  const sweatPriceUsd = sweatInfo.priceUsd;

  // Formula:
  // 1) User receives `amountDzd` Flexy credit
  // 2) Add 10 DZD Flexy & transfer fee -> totalDzd = amountDzd + 10
  // 3) Convert DZD to USD -> baseUsd = totalDzd / usdToDzdRate
  // 4) Add $0.20 platform fee -> totalUsd = baseUsd + 0.20
  // 5) Convert USD to SWEAT coins -> sweatAmount = totalUsd / sweatPriceUsd
  const totalDzdWithFee = amountDzd + flexyFeeDzd;
  const baseUsd = totalDzdWithFee / usdToDzdRate;
  const totalUsd = baseUsd + platformFeeUsd;
  const sweatAmount = totalUsd / sweatPriceUsd;

  return {
    valid: true,
    amountDzd: Number(amountDzd.toFixed(2)),
    flexyFeeDzd: Number(flexyFeeDzd.toFixed(2)),
    totalDzdWithFee: Number(totalDzdWithFee.toFixed(2)),
    platformFeeUsd: Number(platformFeeUsd.toFixed(2)),
    usdToDzdRate: Number(usdToDzdRate.toFixed(2)),
    sweatPriceUsd: Number(sweatPriceUsd.toFixed(6)),
    priceSource: sweatInfo.source,
    priceUpdatedAt: sweatInfo.updatedAt,
    baseUsd: Number(baseUsd.toFixed(4)),
    totalUsd: Number(totalUsd.toFixed(4)),
    sweatAmount: Number(sweatAmount.toFixed(2))
  };
}
