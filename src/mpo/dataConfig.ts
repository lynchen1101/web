/**
 * 数据集数字 ID — 与 `scripts/register-mpo-datasets.mjs` 生成结果一致（见 `scripts/mpo-dataset-ids.json`）。
 * 联调 report-studio 时以该 JSON 为准重新生成 `public/material-plan-ops/data-config.js`。
 */
export const MpoDataConfig = {
  datasets: {
    /** mrp_pr_release_rate · themetis_data.mrp_business_pr_release_rate */
    pr: 7,
    /** mrp_pr_release_rate_orgs · 组织值通常为 `1` / `2`，不是 CN01 */
    pr_orgs: 196,
    /** mpo_forecast_release · themetis_data.jit_dun_demand_plan_qty_adj_detail（SQL 聚合 lv1/lv2/lv3） */
    forecast: 8,
    /** 组织下拉 · 同上表（与 call_orgs 同数据集 ID） */
    forecast_orgs: 204,
    /** jit_call_release_rate · themetis_data.jit_dun_demand_plan_qty_adj_detail */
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