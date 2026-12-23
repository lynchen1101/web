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
REGISTRY="192.168.1.78:8083"
REGISTRY_USER="nexus_app"
REGISTRY_PASSWORD="lianyu_123"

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

echo "推送目标: ${REGISTRY}"

DEFAULT_TAG="$(date +%Y%m%d%H%M)"
read -r -p "镜像 tag [${DEFAULT_TAG}]: " TAG_INPUT
TAG="${TAG_INPUT:-$DEFAULT_TAG}"

echo "构建 ${IMAGE_NAME}:latest ，tag ${TAG}"

cd "${BUILD_DIR}"
DOCKER_BUILDKIT=1 docker build \
  -t "${IMAGE_NAME}:latest" \
  -f Dockerfile .

REMOTE_IMAGE="${REGISTRY}/${IMAGE_NAME}:${TAG}"

echo "登录 ${REGISTRY}"
echo "${REGISTRY_PASSWORD}" | docker login "${REGISTRY}" -u "${REGISTRY_USER}" --password-stdin

echo "本地标记 ${REMOTE_IMAGE}"
docker tag "${IMAGE_NAME}:latest" "${REMOTE_IMAGE}"

echo "推送 ${REMOTE_IMAGE}"
docker push "${REMOTE_IMAGE}"

echo "推送完成: ${REMOTE_IMAGE}"
