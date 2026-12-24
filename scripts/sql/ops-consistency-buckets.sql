-- 运营一致性 · 本期/上期按计划类型汇总
-- 参数：planning_period_code 本期；last_planning_period_code 上期，空则只查本期
-- 各来源按 bucket_from_date/bucket_to_date 归到同期 MASTER_DEMAND_SCHEDULE 的 W/M（含 A/B）
-- 净需求、加工计划从宽表展开；加工计划期次按同日起始或后一个 D 期次；日 bucket 按重叠天数归周
with params as (
  select
    btrim(cast(:planning_period_code as text)) as current_period,
    nullif(btrim(cast(:last_planning_period_code as text)), '') as last_period
),
periods as (
  select current_period as report_period from params
  union
  select last_period from params where last_period is not null
),
mrp_start as (
  select
    p.report_period,
    min(b.bucket_from_date) as period_start
  from periods p
  join themetis_md.md_workbench_period_bucket_details b
    on b.tenant_id = 100008
   and b.workbench_code = 'MASTER_REQUIREMENT_PLANNING'
   and b.planning_period_code = p.report_period
   and coalesce(b.calc_field_flag, false) = false
  group by p.report_period
),
mds_target as (
  select
    b.planning_period_code as report_period,
    btrim(b.bucket_title) as bucket_title,
    b.bucket_from_date,
    b.bucket_to_date
  from themetis_md.md_workbench_period_bucket_details b
  join periods p on p.report_period = b.planning_period_code
  where b.tenant_id = 100008
    and b.workbench_code = 'MASTER_DEMAND_SCHEDULE'
    and coalesce(b.calc_field_flag, false) = false
    and (
      btrim(b.bucket_title) ~ '^W'
      or btrim(b.bucket_title) ~ '^M'
    )
),
mfd_start as (
  select
    planning_period_code as mfd_period,
    min(bucket_from_date) as period_start
  from themetis_md.md_workbench_period_bucket_details
  where tenant_id = 100008
    and workbench_code = 'MFD_PRODUCTION_DEMAND'
    and coalesce(calc_field_flag, false) = false
  group by planning_period_code
),
mfd_pick as (
  select
    s.report_period,
    coalesce(
      (
        select m.mfd_period
        from mfd_start m
        where m.period_start = s.period_start
        order by m.mfd_period
        limit 1
      ),
      (
        select m.mfd_period
        from mfd_start m
        where m.period_start > s.period_start
        order by m.period_start, m.mfd_period
        limit 1
      )
    ) as mfd_period
  from mrp_start s
),
detail_qty as (
  select
    'sop'::text as plan_type,
    btrim(d.planning_period_code) as report_period,
    d.bucket_from_date,
    d.bucket_to_date,
    sum(coalesce(d.bucket_qty, 0)) as bucket_qty
  from themetis_data.scp_mds_planning_details d
  cross join params p
  where d.tenant_id = 100008
    and d.workbench_code = 'MASTER_DEMAND_SCHEDULE'
    and d.figure_code = 'SYS_FIG_CURR_SOP'
    and d.planning_period_code in (p.current_period, p.last_period)
    and coalesce(d.aggregated_type, 'NONE') = 'NONE'
    and d.bucket_from_date is not null
    and d.bucket_to_date is not null
  group by 2, 3, 4

  union all

  select
    'mds'::text,
    btrim(d.planning_period_code),
    d.bucket_from_date,
    d.bucket_to_date,
    sum(coalesce(d.bucket_qty, 0))
  from themetis_data.scp_mds_planning_details d
  cross join params p
  where d.tenant_id = 100008
    and d.workbench_code = 'MASTER_DEMAND_SCHEDULE'
    and d.figure_code in ('SYS_FIG_NET_FORCAST', 'SYS_FIG_DEMAND_ORDER')
    and d.planning_period_code in (p.current_period, p.last_period)
    and coalesce(d.aggregated_type, 'NONE') = 'NONE'
    and d.bucket_from_date is not null
    and d.bucket_to_date is not null
  group by 2, 3, 4

  union all

  select
    'mps'::text,
    btrim(d.planning_period_code),
    d.bucket_from_date,
    d.bucket_to_date,
    sum(coalesce(d.bucket_qty, 0))
  from themetis_data.scp_mps_planning_details d
  cross join params p
  where d.tenant_id = 100008
    and d.workbench_code = 'MASTER_PRODUCTION_SCHEDULE'
    and d.figure_code = 'SYS_FIG_MPS_PLAN_ADJ'
    and d.planning_period_code in (p.current_period, p.last_period)
    and coalesce(d.aggregated_type, 'NONE') = 'NONE'
    and d.bucket_from_date is not null
    and d.bucket_to_date is not null
  group by 2, 3, 4

  union all

  select
    'gross'::text,
    btrim(d.planning_period_code),
    d.bucket_from_date,
    d.bucket_to_date,
    sum(coalesce(d.bucket_qty, 0))
  from themetis_data.scp_mrp_planning_details d
  cross join params p
  where d.tenant_id = 100008
    and d.workbench_code = 'MASTER_REQUIREMENT_PLANNING'
    and d.figure_code = 'SYS_FIG_MRP_DEMAND_TOTAL'
    and d.planning_period_code in (p.current_period, p.last_period)
    and coalesce(d.aggregated_type, 'NONE') = 'NONE'
    and d.bucket_from_date is not null
    and d.bucket_to_date is not null
  group by 2, 3, 4
),
wide as (
  select
    'net'::text as plan_type,
    p.report_period,
    'PURCHASE_FORECAST_SPLIT_BEFORE'::text as workbench_code,
    d.planning_period_code as source_period,
    e.key as bucket_field,
    sum(coalesce(nullif(e.value, '')::numeric, 0)) as bucket_qty
  from periods p
  join themetis_scp.scp_purchase_forecast_item i
    on i.tenant_id = 100008
   and i.workbench_code = 'PURCHASE_FORECAST_SPLIT_BEFORE'
   and i.planning_period_code = p.report_period
   and coalesce(i.aggregated_type, 'NONE') = 'NONE'
  join themetis_scp.scp_purchase_forecast_bucket_data d
    on d.head_id = i.id
   and d.tenant_id = i.tenant_id
   and d.workbench_code = 'PURCHASE_FORECAST_SPLIT_BEFORE'
   and d.figure_code = 'SYS_FIG_NET_PURCHASE_FORECAST'
   and d.planning_period_code = p.report_period
   and coalesce(d.aggregated_type, 'NONE') = 'NONE'
  cross join lateral jsonb_each_text(to_jsonb(d)) e
  where e.key like 'bk_qty_%'
    and coalesce(nullif(e.value, '')::numeric, 0) > 0
  group by p.report_period, d.planning_period_code, e.key

  union all

  select
    'mfg'::text,
    pick.report_period,
    'MFD_PRODUCTION_DEMAND'::text,
    d.planning_period_code,
    e.key,
    sum(coalesce(nullif(e.value, '')::numeric, 0))
  from mfd_pick pick
  join themetis_scp.scp_mfd_planning_item i
    on i.tenant_id = 100008
   and i.workbench_code = 'MFD_PRODUCTION_DEMAND'
   and i.planning_period_code = pick.mfd_period
   and coalesce(i.aggregated_type, 'NONE') = 'NONE'
  join themetis_scp.scp_mfd_bucket_data d
    on d.head_id = i.id
   and d.tenant_id = i.tenant_id
   and d.workbench_code = 'MFD_PRODUCTION_DEMAND'
   and d.figure_code = 'SYS_FIG_MFD_PRODUCTION_DEMAND'
   and d.planning_period_code = pick.mfd_period
   and coalesce(d.aggregated_type, 'NONE') = 'NONE'
  cross join lateral jsonb_each_text(to_jsonb(d)) e
  where pick.mfd_period is not null
    and e.key like 'bk_qty_%'
  group by pick.report_period, d.planning_period_code, e.key
),
long_qty as (
  select
    w.plan_type,
    w.report_period,
    b.bucket_from_date,
    b.bucket_to_date,
    w.bucket_qty
  from wide w
  join themetis_md.md_workbench_period_bucket_details b
    on b.tenant_id = 100008
   and b.workbench_code = w.workbench_code
   and b.planning_period_code = w.source_period
   and b.bucket_field = w.bucket_field
   and coalesce(b.calc_field_flag, false) = false
   and btrim(b.bucket_title) <> 'T1'
),
src_qty as (
  select plan_type, report_period, bucket_from_date, bucket_to_date, bucket_qty
  from detail_qty
  union all
  select plan_type, report_period, bucket_from_date, bucket_to_date, bucket_qty
  from long_qty
),
-- shortcut: 二次引用 src_qty，避免按目标周嵌套重算；解析器不支持 MATERIALIZED
src_ready as (
  select count(*) as n from src_qty
),
rolled as (
  select
    q.plan_type,
    q.report_period,
    t.bucket_title,
    sum(
      q.bucket_qty
      * (least(q.bucket_to_date, t.bucket_to_date) - greatest(q.bucket_from_date, t.bucket_from_date))
      / nullif(q.bucket_to_date - q.bucket_from_date, 0)
    ) as bucket_qty
  from src_qty q
  join mds_target t
    on t.report_period = q.report_period
   and q.bucket_from_date < t.bucket_to_date
   and q.bucket_to_date > t.bucket_from_date
  join src_ready r on r.n >= 0
  group by q.plan_type, q.report_period, t.bucket_title
),
plan_types as (
  select unnest(array['sop', 'mds', 'mps', 'mfg', 'gross', 'net']) as plan_type
)
select
  p.plan_type,
  t.report_period as planning_period_code,
  t.bucket_title,
  coalesce(r.bucket_qty, 0) as bucket_qty
from plan_types p
cross join mds_target t
left join rolled r
  on r.plan_type = p.plan_type
 and r.report_period = t.report_period
 and r.bucket_title = t.bucket_title
order by p.plan_type, t.report_period, t.bucket_title
