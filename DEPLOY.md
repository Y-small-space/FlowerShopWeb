# FlowerShop 服务器部署

这个方案适用于一台 Linux 服务器、单个用户使用、数据存放在服务器本地磁盘的场景。

## 架构

```text
浏览器
  │ HTTPS
Nginx
  ├─ Basic Auth 访问鉴权
  └─ 反向代理
        │
   Next.js 单实例（Docker）
        │
/opt/flowershop/data/DateBase
```

- 不再需要 `GITHUB_TOKEN`。
- 不再使用 GitHub 作为运行时存储。
- 应用只运行一个实例，不做多副本或集群写入。
- 数据目录必须在应用代码之外，更新镜像时不会丢失。

## 一、服务器准备

以 Ubuntu/Debian 为例，服务器需要：

- Docker 和 Docker Compose v2；
- Nginx；
- Certbot；
- `htpasswd`（`apache2-utils`）；
- Git；
- 一个已经解析到服务器的域名；
- 防火墙放行 80、443 端口。

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx apache2-utils git
```

## 二、放置项目和数据

建议目录：

```text
/opt/flowershop/
  app 文件（当前项目）
  data/DateBase/
  backups/
```

### 1. 获取代码

```bash
sudo mkdir -p /opt/flowershop
sudo chown "$USER":"$USER" /opt/flowershop
cd /opt/flowershop
git clone <你的项目仓库地址> .
```

也可以在本地打包项目文件后上传到 `/opt/flowershop`。

### 2. 从 GitHub 迁移现有数据

旧的业务数据位于 `Y-small-space/DB`。只需要把其中的 `DateBase` 复制过来：

```bash
rm -rf /tmp/flowershop-db
git clone --depth 1 https://github.com/Y-small-space/DB.git /tmp/flowershop-db

mkdir -p /opt/flowershop/data
cp -a /tmp/flowershop-db/DateBase /opt/flowershop/data/
mkdir -p /opt/flowershop/data/DateBase/orders /opt/flowershop/data/DateBase/customs
```

如果仓库是私有的，请先配置 SSH key 或使用带访问凭据的 Git 地址。

检查关键文件：

```bash
ls -lh /opt/flowershop/data/DateBase/flawers/flower.xlsx
ls /opt/flowershop/data/DateBase/flawers | wc -l
ls /opt/flowershop/data/DateBase/orders | head
```

容器内应用用户 UID 是 1001，需要保证数据目录对它有读写权限：

```bash
sudo chown -R 1001:1001 /opt/flowershop/data
```

### 3. 确认没有旧数据残留

如果目录里已经有 `DateBase`，请先备份再覆盖，避免误覆盖线上订单：

```bash
sudo cp -a /opt/flowershop/data/DateBase /opt/flowershop/backups/DateBase-before-migration
```

## 三、启动应用

```bash
cd /opt/flowershop
cp .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f flowershop
```

本机检查：

```bash
curl http://127.0.0.1:3000/api/health
```

应该返回包含 `"status":"ok"` 的 JSON。

如果容器启动时报 `EACCES`，通常是数据目录权限问题，再执行一次：

```bash
sudo chown -R 1001:1001 /opt/flowershop/data
docker compose restart flowershop
```

## 四、Nginx、HTTPS 和访问鉴权

### 1. 创建登录账号

```bash
sudo htpasswd -c /etc/nginx/.htpasswd-flowershop admin
```

按提示输入密码。以后增加账号时去掉 `-c`：

```bash
sudo htpasswd /etc/nginx/.htpasswd-flowershop another-user
```

### 2. 先用 HTTP 配置申请证书

先复制临时 HTTP 配置，把域名替换成真实域名：

```bash
sudo mkdir -p /var/www/html
sudo cp deploy/nginx/flowershop-http-bootstrap.conf.example /etc/nginx/conf.d/flowershop.conf
sudo nano /etc/nginx/conf.d/flowershop.conf
```

将文件中的 `flowers.example.com` 全部替换为你的域名，然后检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

申请证书：

```bash
sudo certbot certonly --webroot -w /var/www/html -d 你的域名
```

如果证书申请失败，确认：

- 域名已经解析到服务器公网 IP；
- 80 端口能从公网访问；
- 没有其他 Nginx 站点抢占同一个 `server_name`；
- 如果使用 Cloudflare 代理，临时关闭代理或改用 DNS 验证。

### 3. 切换到正式 HTTPS 配置

```bash
sudo cp deploy/nginx/flowershop.conf.example /etc/nginx/conf.d/flowershop.conf
sudo nano /etc/nginx/conf.d/flowershop.conf
```

把配置里的域名、证书路径都替换为真实域名，然后：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

现在访问 `https://你的域名`，浏览器会先要求输入用户名和密码。

### 4. 防火墙

只开放需要的端口：

```bash
sudo ufw allow 'Nginx Full'
```

确认 3000 端口没有直接暴露到公网。Docker Compose 已把端口绑定到 `127.0.0.1`。

## 五、备份

[deploy/backup.sh](deploy/backup.sh) 会把整个 `data` 目录打包到 `backups`，并删除超过 30 天的本地备份。

```bash
chmod +x deploy/backup.sh
./deploy/backup.sh
ls -lh backups/
```

加入 root 的定时任务：

```bash
sudo crontab -e
```

例如每天凌晨 02:15 备份：

```cron
15 2 * * * /opt/flowershop/deploy/backup.sh >> /var/log/flowershop-backup.log 2>&1
```

本地备份不能替代异地备份。建议再用 `restic`、`rclone` 或云服务器快照做一份异地副本，并定期验证能否恢复。

## 六、验证上线

在浏览器中依次测试：

1. 打开 `/main/setOrder`，确认花材下拉框能加载。
2. 创建一笔测试订单，确认 `data/DateBase/orders/` 出现新文件。
3. 在订单列表编辑、完善、打印和删除测试订单。
4. 在完善页面生成一次 Excel，确认图片能正常嵌入。
5. 确认没有账号密码时访问会返回 401。
6. 执行 `docker compose restart flowershop`，确认数据仍在。
7. 执行备份脚本，并尝试从备份恢复一次。

## 七、上传花材库的注意事项

`/main/uploadPage` 会替换整个 `DateBase/flawers` 目录。上传前建议先运行一次备份。

接口会把上一版花材目录保留为：

```text
data/DateBase/.flawers-backup
```

如果上传了错误的图片包，可以人工恢复：

```bash
cd /opt/flowershop
docker compose stop flowershop
mv data/DateBase/flawers data/DateBase/flawers-bad
mv data/DateBase/.flawers-backup data/DateBase/flawers
docker compose start flowershop
```

确认新数据正常后再删除 `flawers-bad`。

## 八、更新应用

更新前先备份数据：

```bash
cd /opt/flowershop
./deploy/backup.sh
git pull
docker compose up -d --build
docker compose logs -f flowershop
```

## 九、不使用 Docker 的部署方式

如果服务器不适合使用 Docker，也可以在服务器上直接用 Node.js 运行：

```bash
cd /opt/flowershop
npm ci
npm run build
DATA_DIR=/opt/flowershop/data PORT=3000 npm run start
```

用 systemd 或 PM2 托管该进程，再由 Nginx 反向代理到 `127.0.0.1:3000`。不要使用 PM2 cluster 模式，并确保只有一个应用进程写入数据目录。

## 十、迁移后的旧 GitHub 仓库

切换完成后，旧仓库不再被应用写入。建议：

- 保留它作为历史备份；
- 不要同时新旧两套系统都写入，否则很难判断哪边是最新数据；
- 确认服务器数据完整后，再决定是否归档旧仓库。
