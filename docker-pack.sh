#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
REPO_ROOT="$(pwd)"
WORKTREE_DIR=""

cleanup() {
  if [[ -n "${WORKTREE_DIR}" && -d "${WORKTREE_DIR}" ]]; then
    git -C "${REPO_ROOT}" worktree remove --force "${WORKTREE_DIR}" >/dev/null 2>&1 || true
    rm -rf "${WORKTREE_DIR}"
  fi
}
trap cleanup EXIT

IMAGE_NAME="report-studio-web"
REGISTRY="192.168.1.78:8084"
REGISTRY_USER="nexus_app"
REGISTRY_PASSWORD="lianyu_123"
PROFILE="sit"
KUBOARD_URL="http://192.168.1.82:18080"
KUBOARD_USER="sz-dev"
KUBOARD_PASSWORD="sz-dev"
KUBOARD_CLUSTER="engine-dev"
KUBOARD_NAMESPACE="engine-sit"
KUBOARD_DEPLOYMENT="report-studio-web"
KUBOARD_CONTAINER="report-studio-web"

update_kuboard_image() {
  local tag="$1"
  local jar start req pass deploy_json image_repo new_image http_code
  jar="$(mktemp)"
  start="$(curl -sS -c "${jar}" -b "${jar}" -o /dev/null -w "%{url_effective}" -L \
    "${KUBOARD_URL}/kubernetes/${KUBOARD_CLUSTER}/namespace/${KUBOARD_NAMESPACE}/workload/view/Deployment/${KUBOARD_DEPLOYMENT}")"
  req="${start##*req=}"
  req="${req%%&*}"
  if [[ -z "${req}" || "${req}" == "${start}" ]]; then
    echo "Kuboard 登录失败：没有拿到登录票据" >&2
    rm -f "${jar}"
    exit 1
  fi
  pass="$(printf '{"password":"%s","passcode":""}' "${KUBOARD_PASSWORD}")"
  curl -sS -c "${jar}" -b "${jar}" -o /dev/null -X POST \
    "${KUBOARD_URL}/sso/auth/default?req=${req}" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    --data-urlencode "login=${KUBOARD_USER}" \
    --data-urlencode "password=${pass}"
  curl -sS -c "${jar}" -b "${jar}" -o /dev/null -L \
    "${KUBOARD_URL}/sso/approval?req=${req}"
  if ! grep -q "KuboardToken" "${jar}"; then
    echo "Kuboard 登录失败" >&2
    rm -f "${jar}"
    exit 1
  fi

  deploy_json="$(curl -sS -b "${jar}" -w $'\n%{http_code}' \
    "${KUBOARD_URL}/k8s-api/${KUBOARD_CLUSTER}/apis/apps/v1/namespaces/${KUBOARD_NAMESPACE}/deployments/${KUBOARD_DEPLOYMENT}")"
  http_code="${deploy_json##*$'\n'}"
  deploy_json="${deploy_json%$'\n'*}"
  if [[ "${http_code}" == "404" ]]; then
    echo "Kuboard 中未找到 Deployment ${KUBOARD_DEPLOYMENT}（命名空间 ${KUBOARD_NAMESPACE}）" >&2
    echo "镜像已推送成功，请先在 Kuboard 创建部署后再更新版本。" >&2
    rm -f "${jar}"
    return 0
  fi
  if [[ "${http_code}" != "200" ]]; then
    echo "读取 Kuboard Deployment 失败，HTTP ${http_code}" >&2
    echo "${deploy_json}" >&2
    rm -f "${jar}"
    return 1
  fi
  if ! image_repo="$(printf '%s' "${deploy_json}" | KUBOARD_CONTAINER="${KUBOARD_CONTAINER}" KUBOARD_DEPLOYMENT="${KUBOARD_DEPLOYMENT}" node -e '
    let s = "";
    process.stdin.on("data", (d) => { s += d; });
    process.stdin.on("end", () => {
      let body;
      try { body = JSON.parse(s); } catch (error) {
        console.error("Kuboard 返回的不是合法 JSON");
        process.exit(2);
      }
      if (body.code || body.message || body.reason) {
        console.error(body.message || body.reason || JSON.stringify(body));
        process.exit(3);
      }
      const containers = body?.spec?.template?.spec?.containers;
      if (!Array.isArray(containers) || !containers.length) {
        console.error(`Deployment ${process.env.KUBOARD_DEPLOYMENT || ""} 缺少容器定义`);
        process.exit(4);
      }
      const container = containers.find((item) => item.name === process.env.KUBOARD_CONTAINER) || containers[0];
      const image = container && container.image;
      if (!image) {
        console.error(`容器 ${process.env.KUBOARD_CONTAINER} 没有 image 字段`);
        process.exit(5);
      }
      const splitAt = image.lastIndexOf(":");
      process.stdout.write(splitAt > 0 ? image.slice(0, splitAt) : image);
    });
  ')"; then
    echo "无法从 Kuboard Deployment 解析镜像地址" >&2
    rm -f "${jar}"
    return 1
  fi
  new_image="${image_repo}:${tag}"
  echo "调整镜像版本: ${new_image}"
  http_code="$(curl -sS -b "${jar}" -o /dev/null -w "%{http_code}" -X PATCH \
    -H "Content-Type: application/strategic-merge-patch+json" \
    -d "{\"spec\":{\"template\":{\"spec\":{\"containers\":[{\"name\":\"${KUBOARD_CONTAINER}\",\"image\":\"${new_image}\"}]}}}}" \
    "${KUBOARD_URL}/k8s-api/${KUBOARD_CLUSTER}/apis/apps/v1/namespaces/${KUBOARD_NAMESPACE}/deployments/${KUBOARD_DEPLOYMENT}")"
  rm -f "${jar}"
  if [[ "${http_code}" != "200" ]]; then
    echo "调整镜像版本失败，HTTP ${http_code}" >&2
    return 1
  fi
  echo "镜像版本已更新: ${KUBOARD_NAMESPACE}/${KUBOARD_DEPLOYMENT} -> ${tag}"
}

if ! docker info >/dev/null 2>&1; then
  echo "Docker 未启动，正在启动..."
  case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*)
      powershell.exe -NoProfile -Command "Start-Process 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe'"
      ;;
    Darwin)
      open -a Docker
      ;;
    Linux)
      if command -v systemctl >/dev/null 2>&1; then
        sudo systemctl start docker
      else
        sudo service docker start
      fi
      ;;
    *)
      echo "无法识别当前系统，请先手动启动 Docker" >&2
      exit 1
      ;;
  esac
  for _ in $(seq 1 90); do
    if docker info >/dev/null 2>&1; then
      echo "Docker 已启动"
      break
    fi
    sleep 2
  done
  if ! docker info >/dev/null 2>&1; then
    echo "Docker 启动超时，请确认 Docker Desktop 已安装" >&2
    exit 1
  fi
fi

LOCAL_BRANCH="$(git -C "${REPO_ROOT}" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "未知")"
echo "打包来源: 1) 本地分支（当前 ${LOCAL_BRANCH}，默认）  2) 远程分支"
read -r -p "请选择 [1]: " PACK_SOURCE
PACK_SOURCE="${PACK_SOURCE:-1}"

BUILD_DIR="${REPO_ROOT}"
case "${PACK_SOURCE}" in
  1)
    echo "使用本地分支打包: ${LOCAL_BRANCH}"
    ;;
  2)
    read -r -p "请输入远程分支名: " REMOTE_BRANCH
    REMOTE_BRANCH="${REMOTE_BRANCH#origin/}"
    if [[ -z "${REMOTE_BRANCH}" ]]; then
      echo "远程分支名不能为空" >&2
      exit 1
    fi
    echo "拉取 origin/${REMOTE_BRANCH}"
    git -C "${REPO_ROOT}" fetch origin "${REMOTE_BRANCH}"
    git -C "${REPO_ROOT}" rev-parse --verify "origin/${REMOTE_BRANCH}" >/dev/null
    WORKTREE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/report-studio-pack.XXXXXX")"
    git -C "${REPO_ROOT}" worktree add --detach "${WORKTREE_DIR}" "origin/${REMOTE_BRANCH}"
    BUILD_DIR="${WORKTREE_DIR}"
    echo "使用远程分支打包: origin/${REMOTE_BRANCH} ($(git -C "${BUILD_DIR}" rev-parse --short HEAD))"
    ;;
  *)
    echo "无效选项: ${PACK_SOURCE}，请输入 1 或 2" >&2
    exit 1
    ;;
esac

read -r -p "镜像 tag 前缀 [${PROFILE}]: " PROFILE_INPUT
PROFILE="${PROFILE_INPUT:-$PROFILE}"

TIMESTAMP="$(date +%Y%m%d%H%M%S)"
DEFAULT_TAG="${PROFILE}-${TIMESTAMP}"
read -r -p "镜像 tag [${DEFAULT_TAG}]: " TAG_INPUT
TAG="${TAG_INPUT:-$DEFAULT_TAG}"

read -r -p "推送完成后自动更新 Kuboard 镜像版本? [Y/n]: " UPDATE_IMAGE
UPDATE_IMAGE="${UPDATE_IMAGE:-Y}"
case "${UPDATE_IMAGE}" in
  Y|y|yes|YES|是|1)
    UPDATE_IMAGE="Y"
    ;;
  N|n|no|NO|否|2)
    UPDATE_IMAGE="N"
    ;;
  *)
    echo "无效选项: ${UPDATE_IMAGE}，请输入 Y 或 n" >&2
    exit 1
    ;;
esac

echo "构建 ${IMAGE_NAME}:latest ，tag ${TAG}"

cd "${BUILD_DIR}"
DOCKER_BUILDKIT=1 docker build \
  -t "${IMAGE_NAME}:latest" \
  -f Dockerfile .

echo "登录 ${REGISTRY}"
echo "${REGISTRY_PASSWORD}" | docker login "${REGISTRY}" -u "${REGISTRY_USER}" --password-stdin

REMOTE_IMAGE="${REGISTRY}/${IMAGE_NAME}:${TAG}"
docker tag "${IMAGE_NAME}:latest" "${REMOTE_IMAGE}"
docker push "${REMOTE_IMAGE}"

echo "推送完成: ${REMOTE_IMAGE}"
if [[ "${UPDATE_IMAGE}" == "Y" ]]; then
  if ! update_kuboard_image "${TAG}"; then
    echo "镜像已推送，但 Kuboard 版本未更新成功，可稍后手动修改 Deployment 镜像为 ${REMOTE_IMAGE}" >&2
    exit 1
  fi
else
  echo "已跳过更新 Kuboard 镜像版本"
fi
