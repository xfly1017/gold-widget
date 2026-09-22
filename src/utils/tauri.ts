// Tauri 运行环境检测与按需导入。
// 前端同时支持：Tauri 运行时 与 普通浏览器（npm run dev）。
// 在浏览器里 Tauri 专属 API 不可用，相关调用走 no-op 或 localStorage 兜底。

/** 是否在 Tauri 运行时内（而非普通浏览器） */
export function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in window
  );
}

/** 获取当前窗口对象（浏览器下返回 null） */
export async function getAppWindow(): Promise<any | null> {
  if (!isTauri()) return null;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

/** 监听 Tauri 事件（如托盘“立即刷新”）。浏览器下返回空销毁函数。 */
export async function listenTauri(
  event: string,
  cb: (payload: unknown) => void
): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return await listen(event, (e) => cb(e.payload));
}

/** 是否已开启开机自启 */
export async function getAutostartEnabled(): Promise<boolean> {
  if (!isTauri()) return false;
  const { isEnabled } = await import("@tauri-apps/plugin-autostart");
  try {
    return await isEnabled();
  } catch {
    return false;
  }
}

/** 设置开机自启 */
export async function setAutostartEnabled(on: boolean): Promise<void> {
  if (!isTauri()) return;
  const { enable, disable } = await import("@tauri-apps/plugin-autostart");
  try {
    if (on) await enable();
    else await disable();
  } catch {
    /* 忽略：部分环境不支持 */
  }
}

/** 请求 Rust 端真正退出程序（彻底退出，而非隐藏到托盘） */
export async function requestQuit(): Promise<void> {
  if (!isTauri()) {
    // 浏览器中仅做示意
    return;
  }
  const { emit } = await import("@tauri-apps/api/event");
  await emit("request-quit", {});
}
