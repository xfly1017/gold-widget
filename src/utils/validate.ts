// 缓存校验（纯函数，不依赖 Tauri / DOM，便于单元测试）。
//
// 只判断「JSON 能否 parse」不够：必须校验 schema。
// 以下任一情况都视为无效缓存：
//  - 不是对象
//  - usdPerOunce / cnyPerGram / timestamp 不是有限正数
//  - timestamp 超出合理范围（早于 5 年 或 晚于未来 1 天）
//  - 可选字段（changeUsd/changePercent/open/high/low）存在但不是有限数
// 非法缓存：不崩溃、不进入 formatter、不污染 UI，调用方据此重新拉取。

import type { GoldPrice } from "../models/goldPrice";

const FIVE_YEARS_MS = 5 * 365 * 24 * 3600 * 1000;
const ONE_DAY_MS = 24 * 3600 * 1000;

const OPTIONAL_NUMERIC_KEYS = [
  "changeUsd",
  "changePercent",
  "open",
  "high",
  "low",
] as const;

export function validateCachedPrice(obj: unknown): GoldPrice | null {
  if (typeof obj !== "object" || obj === null) return null;
  const o = obj as Record<string, unknown>;

  const usd = o["usdPerOunce"];
  const cny = o["cnyPerGram"];
  const ts = o["timestamp"];

  if (typeof usd !== "number" || !Number.isFinite(usd) || usd <= 0) return null;
  if (typeof cny !== "number" || !Number.isFinite(cny) || cny <= 0) return null;
  if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) return null;

  const now = Date.now();
  if (ts < now - FIVE_YEARS_MS) return null;
  if (ts > now + ONE_DAY_MS) return null;

  for (const k of OPTIONAL_NUMERIC_KEYS) {
    const v = o[k];
    if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) return null;
  }

  return {
    usdPerOunce: usd,
    cnyPerGram: cny,
    changeUsd: (o["changeUsd"] as number | undefined),
    changePercent: (o["changePercent"] as number | undefined),
    open: (o["open"] as number | undefined),
    high: (o["high"] as number | undefined),
    low: (o["low"] as number | undefined),
    timestamp: ts,
  };
}
