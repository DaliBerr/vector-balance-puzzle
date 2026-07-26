# 浮空气球解密工具

一个完全在浏览器中运行的 5×5 加权位置向量零和排列求解器。

在线使用：<https://daliberr.github.io/vector-balance-puzzle/>

## 功能

- 定义禁用格、待填格与固定数字格
- 设置数字 1–6 的全局库存
- 寻找一个答案、限量枚举、判断唯一性
- 手动填写并验证当前布局
- Web Worker 后台搜索，不上传题目数据

## 本地运行

需要 Node.js 22 或更新版本。

```bash
npm install
npm run dev
```

## 检查与构建

```bash
npm test
npm run lint
```

推送到 `main` 后，GitHub Actions 会自动构建并发布 GitHub Pages。
