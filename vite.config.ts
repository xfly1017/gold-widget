import { defineConfig } from "vite";

// 前端开发/构建配置。Tauri 通过 devUrl(5173) 加载，构建产物输出到 dist。
export default defineConfig({
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    // Tauri 在开发模式下通过 localhost 访问，无需 host 暴露
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
  },
});
