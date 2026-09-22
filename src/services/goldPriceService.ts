// 黄金行情数据服务层（方案 A：第三方 API）。
//
// 设计原则：
//  - UI 不直接绑定任何一家 API，只依赖本服务的返回结构（GoldPrice）。
//  - 当前默认数据源无需 Key：
//      美元金价  https://api.gold-api.com/price/XAU
//      汇率      https://open.er-api.com/v6/latest/USD
//  - 如需更换/使用带 Key 的提供商，改这里即可，UI 不动。
//  - 对返回值做基本校验：价格 <=0 / NaN / null / undefined 一律视为异常，
//    由调用方决定是否保留旧缓存（不会把 ¥0.00 这类脏数据写出去）。

import type { GoldPrice } from "../models/goldPrice";
import { computeCnyPerGram } from "../utils/formatter";

// 允许通过 .env (VITE_*) 覆盖端点；未设置则使用免 Key 默认值。
const GOLD_API =
  (import.meta.env.VITE_GOLD_API_BASE ?? "https://api.gold-api.com") +
  "/price/XAU";
const FX_API =
  import.meta.env.VITE_FX_API_BASE ?? "https://open.er-api.com/v6/latest/USD";

/** 请求超时：约 10 秒，防止卡死 */
export const FETCH_TIMEOUT_MS = 10_000;

/** 刷新周期：120 秒 */
export const REFRESH_INTERVAL_MS = 120_000;

/** 失败额外重试间隔：30 秒（最多一次） */
export const RETRY_DELAY_MS = 30_000;

async function fetchJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function num(v: unknown): number | undefined {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return typeof n === "number" && isFinite(n) ? n : undefined;
}

/** 取国际现货黄金（XAU/USD） */
async function fetchGoldSpot(): Promise<{
  usdPerOunce: number;
  changeUsd?: number;
  changePercent?: number;
  open?: number;
  high?: number;
  low?: number;
  timestamp: number;
}> {
  const data = await fetchJson(GOLD_API);
  const price = num(data?.price);
  if (price === undefined || price <= 0) {
    throw new Error("invalid gold price from provider");
  }
  const tsRaw = data?.updatedAt ? Date.parse(String(data.updatedAt)) : NaN;
  const timestamp = isFinite(tsRaw) ? tsRaw : Date.now();
  return {
    usdPerOunce: price,
    changeUsd: num(data?.change),
    changePercent: num(data?.changePercent),
    open: num(data?.open),
    high: num(data?.high),
    low: num(data?.low),
    timestamp,
  };
}

/** 取 USD/CNY 汇率 */
async function fetchUsdCny(): Promise<number> {
  const data = await fetchJson(FX_API);
  const rate = num(data?.rates?.CNY);
  if (rate === undefined || rate <= 0) {
    throw new Error("invalid USD/CNY rate from provider");
  }
  return rate;
}

export interface FetchResult {
  price: GoldPrice;
  /** 程序本次请求成功的时间（毫秒） */
  requestTime: number;
}

/**
 * 获取一次最新行情：
 *  - 并行请求金价与汇率
 *  - 计算人民币/克参考价
 *  - 任何一步异常都会向上抛出，由调用方处理（保留旧缓存、显示“xx分钟前更新”）
 */
export async function fetchGoldPrice(): Promise<FetchResult> {
  const [gold, usdCny] = await Promise.all([
    fetchGoldSpot(),
    fetchUsdCny(),
  ]);

  const cnyPerGram = computeCnyPerGram(gold.usdPerOunce, usdCny);
  if (!isFinite(cnyPerGram) || cnyPerGram <= 0) {
    throw new Error("computed CNY/g is invalid");
  }

  const price: GoldPrice = {
    usdPerOunce: gold.usdPerOunce,
    cnyPerGram,
    changeUsd: gold.changeUsd,
    changePercent: gold.changePercent,
    open: gold.open !== undefined ? computeCnyPerGram(gold.open, usdCny) : undefined,
    high: gold.high !== undefined ? computeCnyPerGram(gold.high, usdCny) : undefined,
    low: gold.low !== undefined ? computeCnyPerGram(gold.low, usdCny) : undefined,
    timestamp: gold.timestamp,
  };

  return { price, requestTime: Date.now() };
}
