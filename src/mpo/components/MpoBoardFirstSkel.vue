<template>
  <div class="mpo-board-mount is-skeleton">
    <section class="panel">
      <div class="topbar">
        <span>{{ title }}</span>
        <div class="center">
          <span class="status">正常</span>
          <span class="value">—</span>
        </div>
        <span class="meta">加载中</span>
      </div>
    </section>
    <section class="panel">
      <div class="chart-wrap mpo-chart-wrap" style="height: 280px">
        <div class="chart-skel" aria-hidden="true">
          <div class="chart-skel-axis-y" />
          <div class="chart-skel-axis-x" />
          <div class="chart-skel-tick" style="left: 14px; top: 52px; width: 28px" />
          <div class="chart-skel-tick" style="left: 14px; top: 112px; width: 22px" />
          <div class="chart-skel-tick" style="left: 14px; top: 172px; width: 26px" />
          <div class="chart-skel-tick" style="left: 14px; top: 232px; width: 20px" />
          <div class="chart-skel-line">
            <svg viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="mpoFirstSkelGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(47,107,255,0.25)" />
                  <stop offset="100%" stop-color="rgba(47,107,255,0)" />
                </linearGradient>
              </defs>
              <path
                class="fill"
                fill="url(#mpoFirstSkelGrad)"
                d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72 L400,240 L0,240 Z"
              />
              <path class="stroke" d="M0,200 L40,160 L90,175 L140,120 L190,130 L240,80 L290,95 L340,60 L400,72" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
</script>
