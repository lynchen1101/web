
FROM docker.m.daocloud.io/library/node:22-alpine AS builder
WORKDIR /app
RUN npm config set registry https://registry.npmmirror.com \
    && npm install -g pnpm@9
COPY package.json pnpm-lock.yaml ./
RUN pnpm config set registry https://registry.npmmirror.com \
    && pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM docker.m.daocloud.io/library/nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80

