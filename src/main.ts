// 黄金浮窗 主控制器
// 串联：数据层 → 渲染 → 自动刷新 → 缓存/断网 → 拖拽/置顶/托盘/开机启动

import "./styles.css";
import { GoldWidget, type WidgetState } from "./components/GoldWidget";
import {
  fetchGoldPrice,
  REFRESH_INTERVAL_MS,
  RETRY_DELAY_MS,
} from "./services/goldPriceService";
import type { GoldPrice } from "./models/goldPrice";
import {
  getAppWindow,
  listenTauri,
  getAutostartEnabled,
  setAutostartEnabled,
  requestQuit,
} from "./utils/tauri";
import {
  loadLastPrice,
  saveLastPrice,
  loadWindowPos,
  saveWindowPos,
  loadAlwaysOnTop,
  saveAlwaysOnTop,
  saveAutostart,
} from "./utils/cache";

const WIDGET_W = 220;
const EDGE_MARGIN = 20;

const widget = new GoldWidget();
const root = document.getElementById("app")!;
root.appendChild(widget.el);

// ---- 右键菜单 ----
const ctxMenu = document.createElement("div");
ctxMenu.className = "ctx-menu hidden";
ctxMenu.innerHTML = `
  <div class="ctx-item disabled" data-action="detail">查看详情</div>
  <div class="ctx-item" data-action="refresh">立即刷新</div>
  <div class="ctx-item" data-action="aot">始终置顶<span class="ctx-check" data-check="aot"></span></div>
  <div class="ctx-item" data-action="autostart">开机启动<span class="ctx-check" data-check="autostart"></span></div>
  <div class="ctx-item" data-action="hide">隐藏</div>
  <div class="ctx-item" data-action="quit">退出</div>
`;
document.body.appendChild(ctxMenu);

// ---- toast ----
const toastEl = document.createElement("div");
toastEl.className = "toast";
document.body.appendChild(toastEl);
let toastTimer: number | null = null;
function toast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 1600);
}

// ---- 运行状态 ----
let lastPrice: GoldPrice | null = null;
let refreshTimer: number | null = null;
let retryTimer: number | null = null;

function render(stale: boolean): void {
  const state: WidgetState = { price: lastPrice, stale };
  widget.update(state);
}

// ---- 刷新 ----
let inFlight = false; // 请求去重：同一时刻只允许一个 refresh 在飞

/**
 * 拉取一次行情。
 * @param isRetry 是否为「失败后的那一次额外重试」
 *   - 普通周期失败：安排一次 30s 后的额外重试（isRetry=false）
 *   - 该重试本身失败：不再重试，回到 120s 正常周期（避免 30s/30s 永久高频轮询）
 */
async function doFetch(isRetry = false): Promise<void> {
  if (inFlight) return; // 已有刷新在飞（如用户连点“立即刷新”），直接忽略
  inFlight = true;
  try {
    const { price } = await fetchGoldPrice();
    lastPrice = price;
    await saveLastPrice(price);
    render(false);
  } catch (err) {
    console.warn("[gold] 行情获取失败，保留上次数据：", err);
    if (lastPrice) render(true); // 不清空，标记 stale
    if (!isRetry && retryTimer == null) {
      // 仅普通失败安排一次额外重试
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        void doFetch(true);
      }, RETRY_DELAY_MS);
    }
  } finally {
    inFlight = false;
  }
}

function startRefreshCycle(): void {
  if (refreshTimer == null) {
    refreshTimer = window.setInterval(() => void doFetch(false), REFRESH_INTERVAL_MS);
  }
}

// ---- 位置：恢复 或 默认右上角（多显示器安全） ----
async function restoreOrDefaultPosition(): Promise<void> {
  const win = await getAppWindow();
  if (!win) return;
  const saved = await loadWindowPos();
  if (saved && typeof saved.x === "number" && typeof saved.y === "number") {
    let inside = false;
    try {
      const monitors = await win.availableMonitors();
      inside = monitors.some((m: any) => {
        const p = m.position;
        const s = m.size;
        return (
          saved.x >= p.x &&
          saved.y >= p.y &&
          saved.x < p.x + s.width &&
          saved.y < p.y + s.height
        );
      });
    } catch {
      inside = true; // 取不到显示器信息时乐观认为有效
    }
    if (inside) {
      const { PhysicalPosition } = await import("@tauri-apps/api/window");
      await win.setPosition(new PhysicalPosition(saved.x, saved.y));
      return;
    }
  }
  // 默认：主显示器右上角 20px
  try {
    const mon = (await win.primaryMonitor()) ?? (await win.currentMonitor());
    if (mon) {
      const { PhysicalPosition } = await import("@tauri-apps/api/window");
      const x = mon.position.x + mon.size.width - WIDGET_W - EDGE_MARGIN;
      const y = mon.position.y + EDGE_MARGIN;
      await win.setPosition(new PhysicalPosition(x, y));
    }
  } catch {
    /* 忽略：不影响核心功能 */
  }
}

// ---- 拖拽 + 记忆位置 ----
function setupDrag(): void {
  widget.el.addEventListener("mousedown", async (e: MouseEvent) => {
    if (e.button !== 0) return;
    const win = await getAppWindow();
    if (win) {
      try {
        await win.startDragging();
      } catch {
        /* ignore */
      }
    }
  });
  window.addEventListener("mouseup", async () => {
    const win = await getAppWindow();
    if (!win) return;
    try {
      const pos = await win.outerPosition();
      await saveWindowPos({ x: pos.x, y: pos.y });
    } catch {
      /* ignore */
    }
  });
}

// ---- 右键菜单 ----
function updateMenuChecks(): void {
  const aot = ctxMenu.querySelector('[data-check="aot"]')!;
  const as = ctxMenu.querySelector('[data-check="autostart"]')!;
  aot.textContent = alwaysOnTop ? "✓" : "";
  as.textContent = autostartOn ? "✓" : "";
}

let alwaysOnTop = false;
let autostartOn = false;

async function toggleAlwaysOnTop(): Promise<void> {
  alwaysOnTop = !alwaysOnTop;
  const win = await getAppWindow();
  if (win) {
    try {
      await win.setAlwaysOnTop(alwaysOnTop);
    } catch {
      /* ignore */
    }
  }
  await saveAlwaysOnTop(alwaysOnTop);
  updateMenuChecks();
}

async function toggleAutostart(): Promise<void> {
  autostartOn = !autostartOn;
  await setAutostartEnabled(autostartOn);
  await saveAutostart(autostartOn);
  updateMenuChecks();
}

function setupContextMenu(): void {
  widget.el.addEventListener("contextmenu", (e: MouseEvent) => {
    e.preventDefault();
    ctxMenu.style.left = `${e.clientX}px`;
    ctxMenu.style.top = `${e.clientY}px`;
    ctxMenu.classList.remove("hidden");
    updateMenuChecks();
  });

  ctxMenu.addEventListener("click", async (e) => {
    const item = (e.target as HTMLElement).closest(".ctx-item") as HTMLElement | null;
    if (!item || item.classList.contains("disabled")) return;
    const action = item.dataset.action;
    ctxMenu.classList.add("hidden");
    switch (action) {
      case "detail":
        toast("详情页将在后续版本提供");
        break;
      case "refresh":
        doFetch();
        break;
      case "aot":
        await toggleAlwaysOnTop();
        break;
      case "autostart":
        await toggleAutostart();
        break;
      case "hide":
        {
          const win = await getAppWindow();
          if (win) await win.hide();
        }
        break;
      case "quit":
        await requestQuit();
        break;
    }
  });

  // 点击别处关闭菜单
  document.addEventListener("click", () => ctxMenu.classList.add("hidden"));
  ctxMenu.addEventListener("click", (e) => e.stopPropagation());
}

// ---- 托盘事件（立即刷新） ----
function setupTray(): void {
  listenTauri("tray-refresh", () => {
    void doFetch(false);
  });
}

// ---- 启动 ----
async function boot(): Promise<void> {
  // 1) 立即展示上次缓存（即使断网也能看到）
  lastPrice = await loadLastPrice();
  if (lastPrice) render(false);

  // 2) 位置 / 置顶 / 开机启动
  await restoreOrDefaultPosition();
  alwaysOnTop = await loadAlwaysOnTop();
  const win = await getAppWindow();
  if (win && alwaysOnTop) {
    try {
      await win.setAlwaysOnTop(true);
    } catch {
      /* ignore */
    }
  }
  // 开机启动状态以插件为准（真值来源）
  autostartOn = await getAutostartEnabled();
  await saveAutostart(autostartOn);

  // 3) 交互与刷新
  setupDrag();
  setupContextMenu();
  setupTray();
  void doFetch(false);
  startRefreshCycle();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => boot());
} else {
  boot();
}
