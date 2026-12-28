<section style="margin: 8px 0 22px; padding: 22px 20px; background-color: #f3f7ff; border-radius: 12px; border: 1px solid #dbe7ff;">
  <p style="margin: 0 0 10px; font-size: 12px; font-weight: bold; letter-spacing: 0.16em; color: var(--md-primary-color);">TUTORIAL · 实战教程</p>
  <p style="margin: 0 0 10px; font-size: 24px; line-height: 1.35; font-weight: 800; color: #1c2430;">从 0 到 1 上手<br/>【你的主题】</p>
  <p style="margin: 0; font-size: 14px; line-height: 1.75; color: #5c6878;">读完这篇教程，你会掌握一套可以直接照着做的完整流程。预计用时 10 分钟。</p>
</section>

> [!TIP]
> **你将学到**：环境准备、核心步骤、常见问题排查，以及一份可复用的检查清单。

## 准备工作

开始之前，请先确认以下事项：

- **环境**：已安装基础运行环境（版本号：`x.x.x` 以上）
- **项目**：准备好一个可用的示例项目
- **时间**：预留 10 分钟专注时间

## 第一步：完成初始化

先创建项目并安装依赖，命令如下：

```bash
# 创建项目
mkdir demo && cd demo

# 安装依赖
npm install
```

<section style="margin: 16px 0; padding: 14px 16px; background-color: #f7f8fa; border-left: 4px solid var(--md-primary-color); border-radius: 0 6px 6px 0;">
  <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #444444;"><strong>要点：</strong>每一步完成后都先运行一次，确认结果符合预期再继续。</p>
</section>

## 第二步：实现核心功能

把关键逻辑写进入口文件，注意保持函数职责单一：

```js
function run(input) {
  // 把这里替换成你的核心逻辑
  return input.trim().toUpperCase();
}

console.log(run('hello weditor'));
```

## 第三步：验证与排查

| 检查项 | 预期结果 | 常见问题 |
| --- | --- | --- |
| 安装依赖 | 无报错完成 | 检查网络与镜像源 |
| 启动服务 | 可以访问页面 | 端口是否被占用 |
| 核心功能 | 输出符合预期 | 检查输入与边界值 |

> [!WARNING]
> **避坑提醒**：不要把密钥写进代码仓库，公开发布前记得检查 `.env` 与配置文件。

<section style="margin: 28px 0 12px; padding: 18px 20px; border: 1px dashed var(--md-primary-color); border-radius: 10px;">
  <p style="margin: 0 0 8px; font-size: 15px; font-weight: bold; color: var(--md-primary-color);">下一步</p>
  <p style="margin: 0; font-size: 14px; line-height: 1.8; color: #333333;">把教程里的示例替换成你自己的场景，并补充一段「常见问题」放在文末，读者的收藏率会更高。</p>
</section>

<p style="margin: 22px 0 0; text-align: center; font-size: 13px; color: #8a9199;">如果这篇教程对你有帮助，欢迎转发给需要的朋友</p>
