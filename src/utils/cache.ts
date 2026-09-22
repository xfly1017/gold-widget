// 本地持久化：行情缓存 + 窗口/设置状态。
// Tauri 下使用 plugin-store（落盘在应用数据目录，跨会话保留）；
// 浏览器下退化为 localStorage（便于 npm run dev 直接预览）。

import { isTauri } from "./tauri";
import type { GoldPrice } from "../models/goldPrice";
import { validateCachedPrice } from "./validate";

const STORE_FILE = "gold-widget.json";
let _storePromise: Promise<any> | null = null;

async function getStore(): Promise<any | null> {
  if (!isTauri()) return null;
  if (!_storePromise) {
    _storePromise = import("@tauri-apps/plugin-store").then((m) =>
      m.load(STORE_FILE, { autoSave: true })
    );
  }
  return _storePromise;
}

export async function storeGet<T>(key: string, fallback: T): Promise<T> {
  if (!isTauri()) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      // 本地存储读取/解析失败（如损坏的 JSON）→ 回退，不崩溃
      return fallback;
    }
  }
  // 即使 store 加载失败（如损坏的 gold-widget.json），也只回退，不抛
  const store = (await getStore().catch(() => null)) as any | null;
  if (!store) return fallback;
  try {
    const v = await store.get(key);
    return (v as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function storeSet(key: string, value: unknown): Promise<void> {
  if (!isTauri()) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* 忽略写入失败 */
    }
    return;
  }
  const store = await getStore();
  if (!store) return;
  await store.set(key, value);
  await store.save();
}

// ---- 具体键 ----

export const LAST_PRICE_KEY = "lastPrice";
export const WINDOW_POS_KEY = "windowPos";
export const ALWAYS_ON_TOP_KEY = "alwaysOnTop";
export const AUTOSTART_KEY = "autostart";

export async function loadLastPrice(): Promise<GoldPrice | null> {
  // 读取后做 schema 校验：非法 JSON / 字段类型错误 / 数值非法
  // 一律返回 null（UI 显示空、不污染、触发重新拉取）
  const raw = await storeGet<unknown>(LAST_PRICE_KEY, null);
  return validateCachedPrice(raw);
}
export async function saveLastPrice(p: GoldPrice): Promise<void> {
  await storeSet(LAST_PRICE_KEY, p);
}

export interface WindowPos {
  x: number;
  y: number;
}
export async function loadWindowPos(): Promise<WindowPos | null> {
  return storeGet<WindowPos | null>(WINDOW_POS_KEY, null);
}
export async function saveWindowPos(pos: WindowPos): Promise<void> {
  await storeSet(WINDOW_POS_KEY, pos);
}

export async function loadAlwaysOnTop(): Promise<boolean> {
  return storeGet<boolean>(ALWAYS_ON_TOP_KEY, false);
}
export async function saveAlwaysOnTop(on: boolean): Promise<void> {
  await storeSet(ALWAYS_ON_TOP_KEY, on);
}

export async function loadAutostart(): Promise<boolean> {
  return storeGet<boolean>(AUTOSTART_KEY, false);
}
export async function saveAutostart(on: boolean): Promise<void> {
  await storeSet(AUTOSTART_KEY, on);
}
