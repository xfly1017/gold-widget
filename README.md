# 黄金桌面浮窗 GoldWidget

Windows 桌面黄金价格小插件。**Tauri 2 + TypeScript（原生 DOM，无 Electron）**，无边框常驻浮窗，开机自启、定时刷新、断网保留上次数据。

> 只做黄金价格展示：美元/盎司 + 人民币/克（国际金价折算参考价）。不做交易、预测、技术指标、详情页、走势图（按需求 MVP 范围，详情页/走势图未实现）。

## 本回合已修复（P0 / 核心 P1）

| # | 问题 | 修复 |
| --- | --- | --- |
| P0 | `tauri.conf.json` 含非法 `bundle.shortcuts` | 已删除 |
| P0 | `Cargo.toml` 未开 `tray-icon` feature（`TrayIconBuilder` 不可用，必编译失败） | `tauri` features 加 `["tray-icon"]` |
| P0 | `main.rs` 无 `fn main()` 二进制入口（必 E0601 编译失败） | 补 `fn main()` + `windows_subsystem` |
| P0 | `default_window_icon().unwrap()` 图标缺失直接 panic | 改为 `Option` 守护，取不到则不建托盘，不崩 |
| P0 | 缺 MSVC 链接器导致无法出包 | 见下方「本机构建」；代码已对齐 Tauri 2.11.1 真实 API |
| P1 | 价格 UI 符号重复（`$ $4,368.60`、`¥ ¥941.70/g /g`） | 符号只在 formatter、单位只在模板，各一层 |
| P1 | 缓存只 `JSON.parse` 不校验 schema | 新增 `validateCachedPrice`：校验 usd/cny/timestamp 为有限正数、timestamp 合理范围、可选字段为有限数；非法一律 `null` 不污染 |
| P1 | 无单实例 | 加 `tauri-plugin-single-instance`：二次启动聚焦已有窗口，不新建进程/浮窗/托盘 |
| P1 | 浮窗占任务栏按钮 | `skipTaskbar: true`（配置）+ 运行时 `set_skip_taskbar(true)` |
| P1 | `open/high/low` 单位注释写成美元/盎司，实际是 CNY/g | 修正注释，消除潜伏类型 bug |
| P1 | 连点「立即刷新」并发三套请求 | `inFlight` 去重，同一时刻仅一个 refresh |
| P1 | 失败 30s 重试会无限叠加 | 仅普通失败安排一次额外重试（`isRetry` 标记），重试失败回到 120s 周期，不递归 |

## ⚠️ 沙箱构建限制（请务必阅读）

本交付所在的**构建沙箱是非管理员、且无任何 C/C++ 链接器（无 MSVC `link.exe`、无 MinGW、无 `lld`），也没有 MSVC CRT / Windows SDK 导入库**。因此：

- 我**无法在本沙箱 `cargo build` 出 `.exe`，也无法在这里弹出真实 Windows 浮窗**。
- 这一限制与代码无关——任何 Tauri 2 Windows 程序都需要本机装有「Visual Studio 生成工具 + Windows SDK」。
- 我在本环境完成的可验证项：**前端 `tsc --noEmit` + `vite build` 全绿**、**29 项纯逻辑单测全过**（缓存校验 18、去重符号 8、CNY/g 换算 3）、**Rust 改动逐处对照本机已下载的 `tauri 2.11.1` / `autostart 2.5.1` / `single-instance 2.4.3` 源码核对签名**。
- **真实窗口 / 托盘 / 置顶 / 单实例 / 断网 / 任务栏 等 GUI 行为，需要你在装有 MSVC 工具的 Windows 上首次 `npm run tauri:dev` 验收**（你 Wanxiang 项目能 tauri 构建，说明该机已具备工具链）。

## 在你机器上构建与验收

### 前提（一次性）
- 已安装 **Visual Studio 生成工具 2022 + 「使用 C++ 的桌面开发」工作负载 + Windows SDK**。
  若缺失，用管理员 PowerShell 执行：
  ```powershell
  winget install Microsoft.VisualStudio.2022.BuildTools --silent --override "--wait --add Microsoft.VisualStudio.Workload.VCTools;includeRecommended --add Microsoft.VisualStudio.Component.Windows11SDK.22621"
  ```
  或打开 Visual Studio Installer 勾选「使用 C++ 的桌面开发」。

### 运行 / 构建
```bash
cd D:\gold-widget
npm install
npm run tauri:dev        # 开发模式，桌面弹出无边框浮窗
# 发布安装包：
npm run tauri build      # 产出 NSIS 安装包（target/release/bundle/）
```

### 验收清单（对应需求，逐项过）
1. **启动**：`tauri:dev` 后真实无边框浮窗出现（即使断网也先显示上次缓存）。
2. **任务栏**：浮窗不占 Windows 任务栏按钮（右下角仅托盘图标）。
3. **系统托盘**：托盘图标存在；「显示 / 隐藏 / 立即刷新 / 退出」均可用；「退出」后进程真正结束（`任务管理器` 无 `gold-widget.exe`）。
4. **关闭窗口**：点关闭/右键「隐藏」→ 隐藏到托盘，不退出。
5. **拖动**：拖到别处 → 退出 → 重开 → 恢复到原位置（多显示器安全）。
6. **置顶**：右键开「始终置顶」→ 普通窗口之上；关闭后恢复。
7. **单实例**：程序运行时再次启动 → 仅 1 个浮窗 / 1 个托盘 / 1 个进程 / 1 套刷新。
8. **断网**：正常取价一次后断网 → 旧价继续显示，标「xx分钟前更新」，不出现 0/NaN/空白/崩溃。
9. **断网冷启动**：有缓存时关闭→保持断网→重开 → 立即显示最后有效价 +「xx分钟前更新」。
10. **缓存损坏**：把 `gold-widget.json` 改成非法 JSON 或 `{"usdPerOunce":"abc"}` → 启动不崩，正常重新拉取。

## 目录结构
```
src/
  models/goldPrice.ts        # 统一数据结构（字段单位已统一注释）
  services/goldPriceService.ts # 可插拔数据层（gold-api.com + open.er-api.com，计算 CNY/g）
  utils/formatter.ts         # 格式化与换算（符号只在此层）
  utils/validate.ts          # 缓存 schema 校验（纯函数）
  utils/cache.ts             # 本地缓存 + 设置持久化（接入校验，坏数据不崩）
  utils/tauri.ts             # Tauri 运行时检测与按需导入
  components/GoldWidget.ts   # 浮窗 UI（模板只放单位）
  main.ts                    # 刷新/缓存/断网/去重/重试/拖拽/置顶/单实例接线
src-tauri/
  src/main.rs                # Rust 入口：插件/托盘/单实例/关闭隐藏/跳过任务栏
  tauri.conf.json            # 窗口(无边框/透明/skipTaskbar)、CSP、bundle
  Cargo.toml
scripts/
  verify-data.mjs            # Phase 1 真实 API 数据链路验证
  logic-test.mts             # 纯逻辑单测（node --experimental-strip-types 运行）
```

## 说明
- 免费数据源 `gold-api.com` 不返回当日 `change/open/high/low`，按「不伪造数据」原则显示 `—`；服务层已预留字段，换用返回涨跌的提供商即可直接显示。
- 人民币克价已在 UI 悬停注明「国际金价折算参考价（非国内金店/银行金条成交价）」。
- 默认刷新 120s、请求超时 10s、失败 30s 额外重试一次。
