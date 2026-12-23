-- PR 直接释放率 · multi_point（各计划员按期次趋势）；过滤条件与 mrp_pr_release_rate-dataset.sql 一致
with detail as (
  select
    btrim(planning_period_code) as period_code,
    case
      when btrim(coalesce(planner_code, '')) = '' or btrim(planner_code) = '计划员为空' then '未指定计划员'
      else btrim(planner_code)
    end as planner_label,
    coalesce(release_pr_cnt, 0)::numeric as release_cnt,
    coalesce(total_pr_cnt, 0)::numeric as total_cnt
  from themetis_data.mrp_business_pr_release_rate
  where planning_period_code is not null
    and btrim(planning_period_code) <> ''
    and substring(lower(btrim(planning_period_code)) from '([0-9]{8})$') is not null
    and to_date(substring(lower(btrim(planning_period_code)) from '([0-9]{8})$'), 'YYYYMMDD')
      between cast(:start_date as date) and cast(:end_date as date)
    and (
      cast(:organization_code as text) is null
      or btrim(cast(:organization_code as text)) = ''
      or btrim(organization_code) = btrim(cast(:organization_code as text))
    )
    and lower(btrim(coalesce(planner_code, ''))) not in (
      'zixiang.wu',
      'xingxing.huang',
      'xiaohua.ao',
      'tommy.long',
      'meixia.liu',
      'lily.xiong',
      'johnny.huang',
      'hunter.cheung',
      'hongyi.fang',
      'duke.chen'
    )
),
periods_ordered as (
  select
    period_code,
    row_number() over (
      order by substring(lower(period_code) from '([0-9]{8})$')
    ) - 1 as period_idx
  from (select distinct period_code from detail) d
),
planner_period as (
  select
    d.planner_label,
    d.period_code,
    p.period_idx,
    sum(d.release_cnt) as release_cnt,
    sum(d.total_cnt) as total_cnt,
    round(100.0 * sum(d.release_cnt) / nullif(sum(d.total_cnt), 0), 1) as rate_pct
  from detail d
  inner join periods_ordered p on p.period_code = d.period_code
  group by d.planner_label, d.period_code, p.period_idx
  having sum(d.total_cnt) > 0
)
select
  'multi_point' as grain,
  planner_label as series_key,
  period_code as bucket_key,
  period_idx::int as sort_no,
  rate_pct::numeric as metric_num,
  total_cnt::bigint as metric_num2,
  null::text as metric_text,
  '{}'::text as attrs
from planner_period
order by series_key, sort_no, bucket_key