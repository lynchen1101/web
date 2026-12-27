-- 急单数量：themetis_data.scp_jit_planning_details_current_out
-- 按 pickupname + createdate + planusername + orgnum 去重后，按月 / 计划员汇总
-- 表内无 erp_plant_code，组织编码使用 orgnum
with params as (
  select
    cast(:start_date as date) as start_d,
    cast(:end_date as date) as end_d,
    nullif(btrim(cast(:organization_code as text)), '') as org_code
),
parsed as (
  select
    btrim(pickupname) as pickupname,
    to_date(left(btrim(createdate), 10), 'YYYY-MM-DD') as create_d,
    coalesce(nullif(btrim(planusername), ''), '未指定计划员') as planner,
    btrim(orgnum) as org_code
  from themetis_data.scp_jit_planning_details_current_out
  where pickupname is not null
    and btrim(pickupname) <> ''
    and createdate is not null
    and btrim(createdate) <> ''
    and left(btrim(createdate), 10) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
),
scoped as (
  select distinct
    p.pickupname,
    p.create_d,
    p.planner,
    p.org_code
  from parsed p
  cross join params x
  where p.create_d between x.start_d and x.end_d
    and (x.org_code is null or p.org_code = x.org_code)
),
month_stat as (
  select
    to_char(create_d, 'FMMM') || '月' as month_label,
    date_trunc('month', create_d)::date as month_start,
    count(*)::numeric as cnt,
    count(distinct planner)::numeric as planners
  from scoped
  group by 1, 2
),
planner_stat as (
  select
    to_char(create_d, 'FMMM') || '月' as month_label,
    date_trunc('month', create_d)::date as month_start,
    planner,
    count(*)::numeric as cnt
  from scoped
  group by 1, 2, 3
),
orgs as (
  select distinct p.org_code as organization_code
  from parsed p
  cross join params x
  where p.create_d between x.start_d and x.end_d
    and p.org_code is not null
    and p.org_code <> ''
)
select
  'month_stat' as grain,
  '' as series_key,
  m.month_label as bucket_key,
  (row_number() over (order by m.month_start) - 1)::int as sort_no,
  m.cnt as metric_num,
  m.planners as metric_num2,
  null::text as metric_text,
  '{}'::text as attrs
from month_stat m
union all
select
  'table_row',
  t.planner,
  t.month_label,
  (row_number() over (order by t.month_start, t.planner) - 1)::int,
  t.cnt,
  0::numeric,
  t.planner,
  '{}'::text
from planner_stat t
union all
select
  'org_code',
  '',
  o.organization_code,
  (row_number() over (order by o.organization_code) - 1)::int,
  null::numeric,
  0::numeric,
  null::text,
  '{}'::text
from orgs o
order by grain, sort_no, bucket_key, series_key
