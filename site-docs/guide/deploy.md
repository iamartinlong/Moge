# 部署与更新

墨格 MOGE 是**单文件可执行程序**：前端页面与后端服务都打包在一个二进制文件里，文章与配置保存在本机 `data/` 目录，不依赖外部数据库或云端服务。本章介绍如何部署、作为后台服务运行，以及如何安全升级到新版本。

## 1. 获取程序

前往 GitHub Releases 下载对应系统的发行包：

- **Windows 64 位**：`moge-windows-amd64.exe`
- **Linux 64 位**：`moge-linux-amd64`
- **校验文件**：`SHA256SUMS.txt`

Release 页面：<https://github.com/iamartinlong/Moge/releases>

下载后建议核对 SHA-256 校验值：

```powershell
# Windows PowerShell
Get-FileHash .\moge-windows-amd64.exe -Algorithm SHA256
```

```bash
# Linux
sha256sum moge-linux-amd64
```

将输出与 `SHA256SUMS.txt` 中对应文件的值对比，一致后再运行。

## 2. 首次启动

### Windows 桌面安装包（推荐日常使用）

下载并运行 `moge-setup-<版本>-amd64.exe` 安装程序：

- 安装到当前用户目录 `%LOCALAPPDATA%\Programs\MOGE`，无需管理员权限
- 自动创建开始菜单与桌面快捷方式（卸载可在 Windows「设置 → 应用」中操作）
- 启动后显示独立桌面窗口，不再依赖浏览器，也没有命令行黑框
- 默认数据目录：`%AppData%\墨格 MOGE\data`，日志：`%AppData%\墨格 MOGE\logs\desktop.log`
- 支持单实例：重复启动会聚焦已有窗口；默认监听 `127.0.0.1:8199`

> [!NOTE]
> 桌面端基于系统 WebView2 运行，Windows 11 已内置；Windows 10 如未安装 WebView2 Runtime 需先安装。

### Windows 服务器/便携单二进制

将 `moge-windows-amd64.exe` 重命名为 `moge.exe`，放到一个可写目录（例如 `D:\Moge\`），双击运行或在终端执行：

```powershell
.\moge.exe
```

适合需要在后台常驻、作为局域网/反代服务或需要 MCP 长期运行时使用；双击会自动打开默认浏览器。

### Linux

```bash
chmod +x moge-linux-amd64
./moge-linux-amd64
```

程序启动后会打印访问地址：

```text
墨格 MOGE 1.3.0  数据目录: /path/to/data  全文检索: true
打开 http://127.0.0.1:8199
```

在浏览器打开 `http://127.0.0.1:8199`，按 [快速上手](./getting-started) 完成管理员初始化即可。

> [!NOTE]
> 默认数据目录是可执行文件同级的 `data/`。如果希望把程序和数据库分开存放，请使用 `-data` 参数或 `MOGE_DATA` 环境变量指定数据目录。

## 3. 启动参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-addr` | `127.0.0.1:8199` | 监听地址与端口；仅监听本机回环地址 |
| `-data` | 可执行文件同级 `data/` | 数据目录；相对路径按当前工作目录解析 |
| `-allow-public` | 关闭 | 允许监听非回环地址（局域网/公网部署时必须显式开启） |
| `-open` | 双击启动为开启，服务/脚本默认关闭 | 启动成功后自动用系统默认浏览器打开页面；可用 `-open=false` 关闭或 `-open=true` 强制开启（桌面安装版不使用该参数，直接显示窗口） |

也可以通过环境变量 `MOGE_DATA` 指定数据目录；同时传入 `-data` 时以命令行为准。

桌面安装版与 CLI 单二进制使用同一套参数中的 `-addr` / `-data`：桌面端默认数据目录为 `%AppData%\墨格 MOGE\data`（可用 `-data` 或 `MOGE_DATA` 指向旧数据目录），不支持 `-allow-public`（仅允许本机回环）。

> [!TIP]
> Windows 下双击运行 `moge.exe` 后会自动打开默认浏览器；如果启动失败（例如 8199 端口被占用），会弹出错误提示框而不是直接闪退。

示例：更换端口并把数据放到独立磁盘：

```bash
./moge -addr 127.0.0.1:8299 -data /var/lib/moge
```

> [!TIP]
> 端口被占用时程序会提示启动失败，换一个端口即可。

## 4. 作为后台服务运行

### Linux（systemd 示例）

假设程序位于 `/opt/moge/moge-linux-amd64`，数据目录为 `/var/lib/moge`：

```ini
# /etc/systemd/system/moge.service
[Unit]
Description=Moge MOGE
After=network.target

[Service]
Type=simple
User=moge
WorkingDirectory=/opt/moge
ExecStart=/opt/moge/moge-linux-amd64 -addr 127.0.0.1:8199 -data /var/lib/moge
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now moge
sudo systemctl status moge
```

确保 `moge` 用户对数据目录有读写权限：`sudo chown -R moge:moge /var/lib/moge`。

### Windows

可以使用 **NSSM**（Non-Sucking Service Manager）把墨格 MOGE 注册为 Windows 服务，实现开机自启、崩溃自动重启和后台运行；也可以把启动命令写入 `.bat` 脚本并用「任务计划程序」设置为登录时启动。

#### 使用 NSSM 注册为 Windows 服务

1. 下载 NSSM（如 `nssm-2.24.zip`），解压后把对应架构目录下的 `nssm.exe` 放到 `C:\tools\nssm\`（或加入 `PATH`），以下命令以管理员身份打开 PowerShell 执行。
2. 假设程序位于 `C:\moge\moge.exe`，数据目录为 `D:\moge-data`：

```powershell
# 安装服务（服务名 moge）
C:\tools\nssm\nssm.exe install moge "C:\moge\moge.exe"

# 启动参数：公网/反向代理访问时加 -allow-public
C:\tools\nssm\nssm.exe set moge AppParameters "-addr 127.0.0.1:8199 -data D:\moge-data -allow-public -open=false"

# 工作目录与日志
C:\tools\nssm\nssm.exe set moge AppDirectory "C:\moge"
C:\tools\nssm\nssm.exe set moge AppStdout "D:\moge-data\logs\moge.log"
C:\tools\nssm\nssm.exe set moge AppStderr "D:\moge-data\logs\moge-error.log"
New-Item -ItemType Directory -Force D:\moge-data\logs | Out-Null

# 日志按大小轮转（每文件约 10MB，旧文件按 moge.log.1 / .2 ... 轮转，需定期清理）
C:\tools\nssm\nssm.exe set moge AppRotateFiles 1
C:\tools\nssm\nssm.exe set moge AppRotateOnline 1
C:\tools\nssm\nssm.exe set moge AppRotateBytes 10485760

# 崩溃后自动重启
C:\tools\nssm\nssm.exe set moge AppExit Default Restart
C:\tools\nssm\nssm.exe set moge AppRestartDelay 3000

# 启动服务
C:\tools\nssm\nssm.exe start moge
Get-Service moge
```

3. 验证与日常维护：

```powershell
# 健康检查
Invoke-RestMethod http://127.0.0.1:8199/api/health

# 停止 / 启动 / 重启 / 卸载
C:\tools\nssm\nssm.exe stop moge
C:\tools\nssm\nssm.exe start moge
C:\tools\nssm\nssm.exe restart moge
C:\tools\nssm\nssm.exe remove moge confirm

# 查看服务配置
C:\tools\nssm\nssm.exe dump moge
```

4. 也可以直接运行 `nssm install moge` 打开图形界面，在 **Application** 页填写程序路径与参数、**I/O** 页配置日志、**Exit actions** 页配置自动重启。

注意事项：

- 服务默认以 `LocalSystem` 运行，请确保该账号对程序目录和数据目录有读写权限；如需指定专用账号，可在服务属性（`services.msc`）的「登录」页修改，或在 NSSM 图形界面设置
- 升级时先 `nssm stop moge`，备份数据目录后替换 `moge.exe`，再 `nssm start moge`
- 通过服务运行时不会弹出命令行窗口；如需临时前台调试，先停止服务再直接执行 `moge.exe`
- 使用 IIS 反向代理时，按上文 IIS 示例保留 `-allow-public` 且只监听 `127.0.0.1:8199`
- 如果数据目录路径包含空格，`AppParameters` 整体用引号，路径部分单独用双引号包住

## 5. 局域网与公网访问

默认只允许本机访问。需要让局域网或公网访问时：

### 推荐：反向代理 + 仅监听回环

公网访问应放在 HTTPS 反向代理之后，MOGE 只监听 `127.0.0.1:8199`。即使只监听回环地址，只要反向代理保留了外部域名 `Host`，也需要加 `-allow-public` 让同源校验按外部域名工作：

```bash
./moge-linux-amd64 -addr 127.0.0.1:8199 -allow-public -data /var/lib/moge
```

Windows 下可配合 IIS，Linux 下可配合 Nginx。不要直接把 `0.0.0.0:8199` 暴露到公网。

### 局域网直接访问

局域网临时给同事使用时，也可以直接监听非回环地址：

```bash
./moge-linux-amd64 -addr 0.0.0.0:8199 -allow-public -data /var/lib/moge
```

访问 `http://<本机IP>:8199`。该方式没有 TLS，仅建议在可信局域网内使用。

Nginx 反向代理示例：

```nginx
server {
    listen 443 ssl http2;
    server_name moge.example.com;

    ssl_certificate     /etc/letsencrypt/live/moge.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/moge.example.com/privkey.pem;

    # 备份包最大 512MB，同时给图片上传留足空间
    client_max_body_size 520m;
    proxy_read_timeout 600s;

    location / {
        proxy_pass http://127.0.0.1:8199;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

注意事项：

- Nginx 转发时 MOGE 需要以 `-addr 127.0.0.1:8199 -allow-public` 启动（反向代理保留外部 Host）
- `Host` 必须与浏览器访问的域名一致（`proxy_set_header Host $host`），否则写操作会被同源校验拒绝
- `X-Forwarded-Proto https` 让登录 Cookie 带上 `Secure` 标记
- 不要通过 Nginx 将 `data/` 目录作为静态文件目录暴露出去
- 个人使用仍建议优先只监听 `127.0.0.1`，需要远程访问时再走反向代理

### IIS 反向代理示例

如果服务器已安装 IIS，可安装 **URL Rewrite** 与 **Application Request Routing (ARR)** 并在 ARR 中启用代理，然后把站点绑定到 HTTPS 域名并转发到本机 MOGE：

```powershell
moge.exe -addr 127.0.0.1:8199 -data D:\moge-data -allow-public
```

站点 `web.config` 示例：

```xml
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <rule name="ReverseProxyToMoge" stopProcessing="true">
          <match url="(.*)" />
          <action type="Rewrite" url="http://127.0.0.1:8199/{R:1}" />
          <serverVariables>
            <set name="HTTP_X_FORWARDED_PROTO" value="https" />
          </serverVariables>
        </rule>
      </rules>
    </rewrite>
    <!-- 必须保留原始 Host，否则 POST/PUT/DELETE 会被同源校验拒绝 -->
    <proxy preserveHostHeader="true" />
    <security>
      <requestFiltering>
        <!-- 备份导入约 528MB，IIS 默认 30MB 需要放大 -->
        <requestLimits maxAllowedContentLength="600000000" />
      </requestFiltering>
    </security>
  </system.webServer>
</configuration>
```

- 如果站点级不允许设置 `HTTP_X_FORWARDED_PROTO` 或 `preserveHostHeader`，需在 `applicationHost.config` 的 `system.webServer` 下配置 `allowedServerVariables` 与 `proxy preserveHostHeader="true"`
- 如安装了 WebDAV 模块，建议在站点移除/禁用，避免拦截 `PUT`/`DELETE`
- 大备份导出较慢时，可适当调大 ARR Proxy timeout（例如 300–600 秒）
- 验证：浏览器登录成功且 `Set-Cookie` 带 `Secure`；API `/api/health` 正常；直接刷新 `/design/...` 等前端路由可回落正常

## 6. 升级到新版本

### 第 1 步：停止服务

先停止正在运行的墨格 MOGE（systemd 用 `sudo systemctl stop moge`，Windows 关闭程序窗口或结束进程）。停止前尽量等待页面显示已保存，正常退出会让 SQLite 事务完整落盘。

### 第 2 步：备份数据

备份整个数据目录（默认是可执行文件同级的 `data/`）：

```bash
# 先停服务再复制，确保数据库文件一致
cp -a /var/lib/moge /var/lib/moge-backup-$(date +%Y%m%d)
```

如果需要迁移图片与头像素材，请同时保留 `uploads/`、`avatars/` 目录；界面中的「导入与备份」只包含当前公众号文章、活动绘图场景与全局配置快照，不包含图片库、回收站与头像（见 [导入与备份](./backup)）。

### 第 3 步：替换程序

将新版本可执行文件替换旧文件：

- 保持原数据目录位置不变；新程序启动时会自动读取并迁移数据结构
- 如果新程序放在不同目录，启动时用 `-data` 指向原有 `data/` 目录
- 从旧版 `weditor-*` 升级到 `moge-*` 时：将新程序放到旧程序所在目录即可继续使用同级 `data/`；若换了目录，请用 `-data` 指定旧数据路径

### 第 4 步：启动并检查

启动新版本，登录后确认：

1. 登录页可以正常进入（升级后可能需要重新登录）
2. 侧边栏 **导入与备份 → 系统状态与索引** 显示的版本号已更新
3. 文章库、图片库中的内容完整，抽查一篇旧文章可以正常打开和预览
4. 如果搜索异常，点击 **重建搜索索引**

### 升级说明

- **登录状态**：v1.0.1 起产品命名统一为 MOGE，登录 Cookie 名称也同步更新，升级后需要重新登录一次；文章、图片与配置不会丢失
- **界面偏好**：浏览器中保存的本地偏好（浅色/深色、侧边栏折叠、手机预览宽度、当前公众号选择）可能恢复默认，重新选择即可
- **搜索索引**：升级后如果搜索不到旧文章，可在「导入与备份」中点击「重建搜索索引」
- **不要跳过备份**：升级前保留一份完整 `data/` 副本，便于异常时回退

### 回滚

如果新版本异常，请停止服务，将升级前备份的 `data/` 目录恢复回去，并换回旧版本可执行文件后启动。不要只替换程序而不恢复数据备份，以免新旧数据结构不兼容。

## 7. 文档站如何更新

本使用手册是独立的 VitePress 文档站，托管在 GitHub Pages：

- 在线地址：<https://iamartinlong.github.io/Moge/>
- 源码目录：仓库 `site-docs/`
- 自动部署：推送到 `main` 且 `site-docs/**` 有变更时，`.github/workflows/docs.yml` 会构建并发布到 GitHub Pages

维护者在本地预览与构建：

```bash
cd site-docs
pnpm install
pnpm docs:dev     # http://localhost:5175/Moge/
pnpm docs:build   # 输出到 site-docs/.vitepress/dist
```

本手册页面中的界面截图由 `site-docs/scripts/capture_screenshots.py` 驱动真实页面生成，界面变动后可重新运行脚本更新 `site-docs/public/screenshots/`。
