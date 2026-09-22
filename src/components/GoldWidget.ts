// 浮窗 UI 组件（无框架，原生 DOM）。
// 只负责把状态渲染成界面，不含业务逻辑。

import type { GoldPrice } from "../models/goldPrice";
import {
  formatUsd,
  formatCnyPerGram,
  formatChangePercent,
  formatTimeShort,
  formatTimeFull,
  formatAgo,
} from "../utils/formatter";

export interface WidgetState {
  price: GoldPrice | null;
  /** 上次刷新失败，当前显示的是旧缓存 */
  stale: boolean;
}

export class GoldWidget {
  el: HTMLDivElement;
  private usd: HTMLSpanElement;
  private cny: HTMLSpanElement;
  private change: HTMLSpanElement;
  private time: HTMLSpanElement;
  private hint: HTMLSpanElement;

  constructor() {
    this.el = document.createElement("div");
    this.el.className = "widget";
    this.el.innerHTML = `
      <div class="row-top">
        <span class="brand">GOLD</span>
        <span class="hint hidden">数据暂未更新</span>
      </div>
      <div class="price-usd">
        <span class="val" data-usd>--</span><span class="unit"> / oz</span>
      </div>
      <div class="price-cny">
        <span class="val" data-cny>--</span><span class="unit"> / g</span>
      </div>
      <div class="row-bottom">
        <span class="change" data-change>—</span>
        <span class="time" data-time>--:--</span>
      </div>
    `;
    this.usd = this.el.querySelector("[data-usd]")!;
    this.cny = this.el.querySelector("[data-cny]")!;
    this.cny.title = "人民币价格为国际金价折算参考价（非国内金店/银行金条成交价）";
    this.change = this.el.querySelector("[data-change]")!;
    this.time = this.el.querySelector("[data-time]")!;
    this.hint = this.el.querySelector(".hint")!;
  }

  update(state: WidgetState): void {
    const p = state.price;
    if (!p) {
      this.usd.textContent = "--";
      this.cny.textContent = "--";
      this.change.textContent = "—";
      this.change.className = "change";
      this.time.textContent = "--:--";
      this.time.removeAttribute("title");
      this.hint.classList.add("hidden");
      return;
    }

    this.usd.textContent = formatUsd(p.usdPerOunce);
    this.cny.textContent = formatCnyPerGram(p.cnyPerGram);

    if (typeof p.changePercent === "number" && isFinite(p.changePercent)) {
      const up = p.changePercent > 0;
      const down = p.changePercent < 0;
      const arrow = up ? "↑" : down ? "↓" : "";
      this.change.textContent = `${arrow} ${formatChangePercent(p.changePercent)}`;
      this.change.className = "change " + (up ? "up" : down ? "down" : "flat");
    } else {
      this.change.textContent = "—";
      this.change.className = "change";
    }

    if (state.stale) {
      this.time.textContent = formatAgo(p.timestamp);
    } else {
      this.time.textContent = formatTimeShort(p.timestamp);
    }

    // 悬停显示完整行情时间
    this.time.setAttribute("title", `行情时间：${formatTimeFull(p.timestamp)}`);

    if (state.stale) this.hint.classList.remove("hidden");
    else this.hint.classList.add("hidden");
  }
}
