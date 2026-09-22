// 纯逻辑单测（不依赖浏览器 / Tauri）。
// 运行：node --experimental-strip-types scripts/logic-test.mts
// 目的：在没有 MSVC 链接器的沙箱里，也能真实验证 P1 修复：
//   1) 缓存 schema 校验（坏 JSON / 类型错误 / 非法数值 一律 null，不崩不污染）
//   2) 价格格式化无重复符号（$ / ¥ 只在 formatter，单位只在模板）
//   3) 人民币/克 换算公式正确（CNY/g = USD/oz × USD/CNY ÷ 31.1034768）

import { validateCachedPrice } from "../src/utils/validate.ts";
import {
  formatUsd,
  formatCnyPerGram,
  computeCnyPerGram,
} from "../src/utils/formatter.ts";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = ""): void {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}  ${extra}`);
  }
}

console.log("\n[缓存 schema 校验]");
const now = Date.now();
const good = {
  usdPerOunce: 3680.25,
  cnyPerGram: 846.32,
  changeUsd: 22.38,
  changePercent: 0.62,
  open: 3650.1,
  high: 3690.5,
  low: 3640.0,
  timestamp: now,
};
check("合法缓存 → 原样返回", validateCachedPrice(good) !== null);
check(
  "返回的字段值正确",
  (() => {
    const v = validateCachedPrice(good)!;
    return (
      v.usdPerOunce === 3680.25 &&
      v.cnyPerGram === 846.32 &&
      v.timestamp === now
    );
  })()
);

check("usdPerOunce 为字符串 'abc' → null", validateCachedPrice({ usdPerOunce: "abc", cnyPerGram: 1, timestamp: now }) === null);
check("usdPerOunce=null 且 cnyPerGram={} → null", validateCachedPrice({ usdPerOunce: null, cnyPerGram: {}, timestamp: now }) === null);
check("usdPerOunce <= 0 → null", validateCachedPrice({ usdPerOunce: -5, cnyPerGram: 1, timestamp: now }) === null);
check("cnyPerGram <= 0 → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 0, timestamp: now }) === null);
check("usdPerOunce = NaN → null", validateCachedPrice({ usdPerOunce: NaN, cnyPerGram: 1, timestamp: now }) === null);
check("缺少 timestamp → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1 }) === null);
check("timestamp = 0 → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: 0 }) === null);
check("timestamp 为字符串 → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: "x" }) === null);
check("可选字段 open 为字符串 → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: now, open: "bad" }) === null);
check("可选字段 open 为 NaN → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: now, open: NaN }) === null);
check("timestamp 远在未来(>now+1天) → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: now + 2 * 86400000 }) === null);
check("timestamp 早于 5 年 → null", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: now - 6 * 365 * 86400000 }) === null);
check("非法 JSON 解析后得到 null → null", validateCachedPrice(null) === null);
check("非法 JSON 解析后得到 undefined → null", validateCachedPrice(undefined) === null);
check("完全是字符串(模拟 JSON.parse 失败后的脏值) → null", validateCachedPrice("garbage") === null);
check("合法缓存 + 可选字段为有限数 → 通过", validateCachedPrice({ usdPerOunce: 1, cnyPerGram: 1, timestamp: now, open: 0.5, high: 9.9, low: 0.1 }) !== null);

console.log("\n[价格格式化：无重复符号]");
const usdStr = formatUsd(4368.6);
const cnyStr = formatCnyPerGram(941.7);
check("formatUsd 只含一个 $", (usdStr.match(/\$/g) || []).length === 1, `got=${usdStr}`);
check("formatUsd 值正确", usdStr === "$4,368.60", `got=${usdStr}`);
check("formatCnyPerGram 只含一个 ¥", (cnyStr.match(/¥/g) || []).length === 1, `got=${cnyStr}`);
check("formatCnyPerGram 不含 /g（单位交给模板）", !cnyStr.includes("/g") && cnyStr === "¥941.70", `got=${cnyStr}`);

// 模拟 UI 模板拼接：符号(formatter) + 单位(模板) 各一层
const uiUsd = `${usdStr} / oz`;
const uiCny = `${cnyStr} / g`;
check("最终 USD 显示 = $4,368.60 / oz", uiUsd === "$4,368.60 / oz", `got=${uiUsd}`);
check("最终 CNY 显示 = ¥941.70 / g", uiCny === "¥941.70 / g", `got=${uiCny}`);
check("无 '$ $' 重复符号", !uiUsd.includes("$ $") && !uiCny.includes("¥ ¥"));
check("无 '/g /g' 重复单位", !uiCny.includes("/g /g"));

console.log("\n[人民币/克 换算]");
const cny = computeCnyPerGram(3680.25, 6.7047);
const expected = (3680.25 * 6.7047) / 31.1034768;
check("CNY/g 有限且 > 0", Number.isFinite(cny) && cny > 0, `got=${cny}`);
check("CNY/g 等于 USD/oz × USD/CNY ÷ 31.1034768", Math.abs(cny - expected) < 1e-6, `got=${cny} expected=${expected}`);
check("CNY/g 数量级合理 (≈793)", cny > 700 && cny < 900, `got=${cny}`);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
