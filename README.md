# 飞书定时消息（Vite + vite-plugin-monkey）

这是一个干净的 `vite-plugin-monkey` 用户脚本项目。

## 目录结构

```txt
feishu-schedule-message-vite/
├── .gitignore
├── package.json
├── vite.config.mjs
├── README.md
└── src/
    └── main.js
```

## 使用方式

1. 安装依赖

```bash
pnpm install
```

2. 开发调试

```bash
pnpm dev
```

3. 构建脚本

```bash
pnpm build
```

构建后在 `dist/` 下获取：

- `feishu-schedule-message.user.js`
- `feishu-schedule-message.meta.js`
