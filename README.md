# FlowerShop

花店订单、报关和打印管理内部工具。项目使用 Next.js 14，数据和花材图片全部保存在运行应用的服务器本地磁盘，不再依赖 GitHub 或数据库。

## 功能

- 创建订单：选择客户、日期和花材，自动保存到本地 Excel。
- 订单列表：按客户浏览、编辑、完善和删除订单。
- 完善订单：维护费用、数量、进价、售价和打印所需信息。
- 打印 Excel：在浏览器中生成包含花材图片的订单 Excel 并下载。
- 客户汇总：生成并下载 `customs.xlsx`。
- 花材库上传：上传 `flower.xlsx` 和花材图片 ZIP；上传失败会保留旧数据。

## 数据存储

默认数据根目录是项目下的 `data/`，也可以通过 `DATA_DIR` 指定：

```text
$DATA_DIR/
└─ DateBase/
   ├─ flawers/
   │  ├─ flower.xlsx
   │  ├─ 1.jpg
   │  ├─ 2.png
   │  └─ ...
   ├─ orders/
   │  └─ <客户名>_<年>-<月>-<日>.xlsx
   └─ customs/
      └─ customs.xlsx
```

`flawers` 是原项目已有的目录拼写，为兼容历史数据保持不变。上传新花材库时，上一版会保留在 `DateBase/.flawers-backup/`。

## 本地开发

要求 Node.js 18.17 以上，推荐 Node.js 20 或 22。

```bash
npm install
cp .env.example .env.local
npm run dev
```

打开 http://localhost:3000 。

项目初次启动时没有数据，需要把原有数据复制到 `data/DateBase`。下面是 Linux/macOS 的迁移方法，Windows 可把复制命令替换为 `Copy-Item -Recurse`：

```bash
git clone --depth 1 https://github.com/Y-small-space/DB.git /tmp/flowershop-db
mkdir -p data
cp -a /tmp/flowershop-db/DateBase data/
npm run dev
```

迁移后无需 `GITHUB_TOKEN`。当前代码已经不会访问 GitHub。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATA_DIR` | `./data` | 数据根目录；Docker 中固定为 `/data` |
| `MAX_UPLOAD_BYTES` | `524288000` | 上传请求总大小限制，约 500 MiB |
| `MAX_EXTRACTED_BYTES` | `1073741824` | ZIP 解压后的图片总大小限制，约 1 GiB |
| `TZ` | `Asia/Shanghai` | 运行时区 |

## 常用脚本

```bash
npm run dev        # 开发环境
npm run build      # 生产构建
npm run start      # 启动已构建的生产版本
npm run typecheck  # TypeScript 检查
npm run lint       # ESLint
```

## 部署

生产部署、数据迁移、Nginx HTTPS、访问鉴权和备份步骤见 [DEPLOY.md](DEPLOY.md)。

> 当前存储方式按“单服务器、单实例、单用户”设计。不要同时运行多个应用实例向同一个数据目录写入。
