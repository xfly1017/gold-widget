// 黄金桌面浮窗 - Tauri 2 入口
//
// 职责：
//  - 注册插件：本地存储(store)、开机自启(autostart)、单实例(single-instance)
//  - 创建系统托盘（显示/隐藏/立即刷新/退出）
//  - 单实例：已运行时再次启动 → 聚焦已有窗口，不新建进程/浮窗/托盘
//  - 拦截窗口关闭事件：默认隐藏到托盘而不是退出
//
// 浮窗的 UI、数据获取、拖动、置顶、刷新逻辑都在前端 (src/) 实现。

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{Menu, MenuItemBuilder},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        // 单实例：第二个启动实例不会新建窗口，而是触发此回调聚焦已有窗口
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
                let _ = w.unminimize();
            }
        }))
        .setup(|app| {
            // 前端（右键“退出”）请求彻底退出程序
            let handle = app.handle().clone();
            app.listen("request-quit", move |_event| {
                handle.exit(0);
            });

            // 主窗口：不占 Windows 任务栏（作为桌面 Widget 常驻托盘）
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_skip_taskbar(true);
            }

            // ---- 系统托盘 ----
            // 图标来自 bundle 配置；若因某种原因取不到则干脆不建托盘，避免 unwrap panic
            if let Some(icon) = app.default_window_icon().cloned() {
                let show_item =
                    MenuItemBuilder::with_id("show", "显示黄金浮窗").enabled(true).build(app)?;
                let hide_item =
                    MenuItemBuilder::with_id("hide", "隐藏黄金浮窗").enabled(true).build(app)?;
                let refresh_item =
                    MenuItemBuilder::with_id("refresh", "立即刷新").enabled(true).build(app)?;
                let quit_item =
                    MenuItemBuilder::with_id("quit", "退出").enabled(true).build(app)?;

                let menu =
                    Menu::with_items(app, &[&show_item, &hide_item, &refresh_item, &quit_item])?;

                TrayIconBuilder::with_id("gold-tray")
                    .icon(icon)
                    .tooltip("黄金浮窗")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "show" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                        "hide" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.hide();
                            }
                        }
                        "refresh" => {
                            // 通知前端立即刷新
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.emit("tray-refresh", ());
                            }
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        // 左键单击托盘图标：显示并聚焦窗口
                        if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                            let app = tray.app_handle();
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            // 关闭按钮：阻止真正退出，隐藏到托盘
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn main() {
    run();
}
