import { defineConfig } from "vite";
import monkey from "vite-plugin-monkey";

export default defineConfig({
  build: {
    minify: false,
  },
  plugins: [
    monkey({
      entry: "src/main.js",
      server: {
        open: false,
        prefix: "dev:",
      },
      build: {
        fileName: "feishu-schedule-message.user.js",
        metaFileName: true,
      },
      userscript: {
        name: "飞书定时消息",
        namespace: "https://github.com/feishu/schedule-message",
        description: "在飞书聊天界面增加定时发送按钮并调用原生定时消息能力",
        author: "ztxtxwd",
        version: "1.0.0",
        match: ["https://*.feishu.cn/*"],
        icon: "https://www.google.com/s2/favicons?sz=64&domain=feishu.cn",
        grant: ["none"],
        "run-at": "document-idle",
      },
    }),
  ],
});
