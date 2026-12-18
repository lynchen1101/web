# 报表平台镜像

在项目根目录执行。Windows 请用 Git Bash 或已配置 bash 的终端。

```bash
pnpm docker:pack
# 或
bash docker-pack.sh
```

交互流程：

1. 选择打包来源：本地分支或远程分支
2. 确认镜像 tag（默认年月日时分，例如 `202612181039`）

脚本会自动检查并尝试启动 Docker，按 `Dockerfile` 构建 `report-studio-web:latest`。推送顺序是先登录 `192.168.1.78:8083`，再把本地镜像标记为 `192.168.1.78:8083/report-studio-web:tag`，最后推送。`8083` 只负责接收推送，推上去后同一标签会出现在 `8084`。Kuboard 里的镜像地址继续写 `192.168.1.78:8084/report-studio-web:tag`，只改 tag。

镜像分两阶段：`node:22-alpine` 执行 `pnpm build`，`nginx:1.27-alpine` 托管 `dist`。基础镜像和 npm 源写在 `Dockerfile` 里。容器监听 80。`/api/` 由 `nginx.conf` 固定代理到 `http://report-studio-server:8086`，前端和后端需在同一 Docker 网络，且后端服务名为 `report-studio-server`。

## 启动

```bash
docker run --rm -p 8088:80 report-studio-web:latest
```

浏览器访问 `http://localhost:8088`。页面请求 `/api/` 会转到容器网络里的 `report-studio-server:8086`。

容器不提供 Vite Mock。当前登录仍是前端演示入口，正式开放前需要后端或网关落实身份验证和访问控制。
