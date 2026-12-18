# 报表平台镜像

在项目根目录执行。Windows 请用 Git Bash 或已配置 bash 的终端。

```bash
pnpm docker:pack
# 或
bash docker-pack.sh
```

交互流程：

1. 选择打包来源：本地分支或远程分支
2. 输入镜像 tag 前缀（默认 `sit`，只影响 tag，不改变镜像内容）
3. 确认镜像 tag（默认 `sit-时间戳`）
4. 是否推送后自动更新 Kuboard 镜像版本

脚本会自动检查并尝试启动 Docker，按 `Dockerfile` 构建 `report-studio-web:latest`，登录 `192.168.1.78:8084` 后推送版本标签，并更新 Kuboard Deployment `engine-sit/report-studio-web`。

镜像分两阶段：`node:22-alpine` 执行 `pnpm build`，`nginx:1.27-alpine` 托管 `dist`。基础镜像和 npm 源写在 `Dockerfile` 里。容器监听 80。`/api/` 由 `nginx.conf` 固定代理到 `http://report-studio-server:8086`，前端和后端需在同一 Docker 网络，且后端服务名为 `report-studio-server`。

## 启动

```bash
docker run --rm -p 8088:80 report-studio-web:latest
```

浏览器访问 `http://localhost:8088`。页面请求 `/api/` 会转到容器网络里的 `report-studio-server:8086`。

容器不提供 Vite Mock。当前登录仍是前端演示入口，正式开放前需要后端或网关落实身份验证和访问控制。
