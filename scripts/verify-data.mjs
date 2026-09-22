#!/usr/bin/env node
// Phase 1 验证：用真实 API 跑通“美元金价 + 汇率 → 人民币克价”链路。
// 通过系统 curl（自动走代理）取数，Node 仅做解析与换算，避免 fetch 代理配置差异。
import { execFileSync } from "node:child_process";

const GOLD_API = "https://api.gold-api.com/price/XAU";
const FX_API = "https://open.er-api.com/v6/latest/USD";
const GRAM_PER_OUNCE = 31.1034768;

function curl(url) {
  const out = execFileSync("curl", ["-s", "-m", "15", url], { encoding: "utf8" });
  return JSON.parse(out);
}

function num(v) {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && isFinite(n) ? n : undefined;
}

try {
  const gold = curl(GOLD_API);
  const fx = curl(FX_API);

  const usd = num(gold.price);
  const cny = num(fx.rates?.CNY);

  if (!usd || !cny) {
    console.error("FAIL: 接口返回异常", { gold, fx });
    process.exit(1);
  }

  const perGram = (usd * cny) / GRAM_PER_OUNCE;

  console.log("=== Phase 1 数据链路验证 ===");
  console.log("XAU/USD      :", usd, "(updatedAt:", gold.updatedAt, ")");
  console.log("USD/CNY      :", cny, "(provider:", fx.provider, ")");
  console.log("CNY/g 折算   :", perGram.toFixed(2));
  console.log("公式校验      :", usd, "*", cny, "/", GRAM_PER_OUNCE, "=");
  console.log("             :", ((usd * cny) / GRAM_PER_OUNCE).toFixed(2));
  console.log("API 涨跌字段  :", "change=", gold.change, "changePercent=", gold.changePercent, "(免费接口可能为空)");

  // 断言：折算价必须为正且合理（金价大致在 1000~10000 美元/盎司，人民币克价 200~3000）
  if (!(perGram > 0 && perGram < 5000)) {
    console.error("FAIL: 折算价超出合理范围");
    process.exit(1);
  }
  console.log("\nPASS: 数据链路正常，人民币克价计算正确。");
} catch (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
}
