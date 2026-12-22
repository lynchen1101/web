/**
 * 数据集数字 ID — 与 `scripts/register-mpo-datasets.mjs` 生成结果一致（见 `scripts/mpo-dataset-ids.json`）。
 * 联调 report-studio 时以该 JSON 为准重新生成 `public/material-plan-ops/data-config.js`。
 */
export const MpoDataConfig = {
  datasets: {
    /** mrp_pr_release_rate · line_point / top / bar_h_point */
    pr: 7,
    /** mrp_pr_release_rate_orgs · 组织值通常为 `1` / `2`，不是 CN01 */
    pr_orgs: 196,
    /** mrp_pr_release_rate_planner_trend · multi_point */
    pr_planner_trend: 296,
    /** mpo_forecast_release · LV1 期次折线（release_rate 在 SQL） */
    forecast: 8,
    /** mpo_forecast_release_lv2 · 参数 planning_period_code */
    forecast_lv2: 297,
    /** mpo_forecast_release_lv3 · 参数 planning_period_code */
    forecast_lv3: 298,
    /** 组织下拉 · 同上表 */
    forecast_orgs: 281,
    /** jit_call_release_rate · themetis_data.jit_dun_demand_plan_qty_adj_detail（SQL 聚合 period/day） */
    call: 9,
    /** jit_call_release_rate_orgs */
    call_orgs: 204,
  /**
   * mrp_jit_ok_rate → themetis_data.mrp_business_jit_ok_rate（按 planning_period_code + figure_code 查明细；
   * 准确率 = Σ实际(source=figure) / Σ计划(MRP_PLAN)，在浏览器聚合）
   */
    mrp_accuracy: 6,
  /** mrp_jit_ok_rate_periods → 同上表 DISTINCT 期次 + min/max(bucket_from_date) */
    mrp_accuracy_periods: 195,
    /** mrp_plan_wave_rate · themetis_data.mrp_business_kpi_wave_rate */
    wave: 11,
    /** mpo_demand_fulfill_rate · themetis_data.mrp_demand_plan_qty_adj_detail */
    fulfill: 12,
    /** mpo_commit_achieve_rate · themetis_data.mrp_business_delivery_complete_rate */
    commit: 13,
    /** mpo_commit_achieve_rate_orgs */
    commit_orgs: 239,
    /** mpo_manual_rp_stat · themetis_data.mrp_suggest_pr_detail_t */
    manual_rp: 14,
    /** mpo_manual_rp_orgs */
    manual_rp_orgs: 249,
    /** mpo_urgent_qty · board 行（grain） */
    urgent: 10,
  },
} as const