// 格式化与换算工具。

/** 1 金衡盎司 = 31.1034768 克 */
export const GRAM_PER_OUNCE = 31.1034768;

/**
 * 人民币/克 换算：
 *   人民币/克 = 美元/盎司 × USD/CNY ÷ 31.1034768
 */
export function computeCnyPerGram(usdPerOunce: number, usdCny: number): number {
  return (usdPerOunce * usdCny) / GRAM_PER_OUNCE;
}

/** 美元金价：$3,680.25 */
export function formatUsd(v: number): string {
  return (
    "$" +
    v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/**
 * 人民币克价：¥846.32
 * 注意：这里只负责「¥ 符号 + 数字」。单位「/g」由 UI 模板负责，
 * 保证符号与单位在整个项目里只有一层拼接，避免重复。
 */
export function formatCnyPerGram(v: number): string {
  return (
    "¥" +
    v.toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/** 涨跌幅：+0.62% / -0.31% / 0.00% */
export function formatChangePercent(v: number): string {
  const sign = v > 0 ? "+" : "";
  return sign + v.toFixed(2) + "%";
}

/** 涨跌额：+22.38 */
export function formatChangeUsd(v: number): string {
  const sign = v > 0 ? "+" : "";
  return sign + v.toFixed(2);
}

/** 短时分：09:42（行情时间） */
export function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 完整时间：2026-09-21 09:42:18 */
export function formatTimeFull(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 相对时间：18分钟前更新 */
export function formatAgo(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, Math.floor((now - ts) / 1000));
  if (diff < 60) return `${diff}秒前更新`;
  const min = Math.floor(diff / 60);
  if (min < 60) return `${min}分钟前更新`;
  const h = Math.floor(min / 60);
  return `${h}小时前更新`;
}
