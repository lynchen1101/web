-- PR 直接释放率 · 汇总 grain：line_point / top / bar_h_point（与 prReleaseAdapter 口径一致）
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
period_line as (
  select
    period_code,
    sum(release_cnt) as release_cnt,
    sum(total_cnt) as total_cnt,
    round(100.0 * sum(release_cnt) / nullif(sum(total_cnt), 0), 1) as rate_pct,
    row_number() over (
      order by substring(lower(period_code) from '([0-9]{8})$')
    ) - 1 as period_idx
  from detail
  group by period_code
  having sum(total_cnt) > 0
),
planner_interval as (
  select
    planner_label,
    sum(release_cnt) as release_cnt,
    sum(total_cnt) as total_cnt,
    round(100.0 * sum(release_cnt) / nullif(sum(total_cnt), 0), 1) as rate_pct
  from detail
  group by planner_label
  having sum(total_cnt) > 0
),
top3 as (
  select
    planner_label,
    rate_pct,
    total_cnt,
    row_number() over (order by rate_pct desc) - 1 as sort_no
  from (
    select planner_label, rate_pct, total_cnt
    from planner_interval
    where planner_label <> '未指定计划员'
    order by rate_pct desc
    limit 3
  ) picked
)
select
  'line_point' as grain,
  'direct' as series_key,
  period_code as bucket_key,
  period_idx::int as sort_no,
  rate_pct::numeric as metric_num,
  total_cnt::bigint as metric_num2,
  null::text as metric_text,
  json_build_object(
    'release_pr_cnt', release_cnt::bigint,
    'total_pr_cnt', total_cnt::bigint
  )::text as attrs
from period_line
union all
select
  'top',
  planner_label,
  '',
  sort_no::int,
  rate_pct::numeric,
  total_cnt::bigint,
  null::text,
  '{}'::text
from top3
union all
select
  'bar_h_point',
  planner_label,
  '',
  (row_number() over (order by rate_pct desc) - 1)::int,
  rate_pct::numeric,
  total_cnt::bigint,
  null::text,
  '{}'::text
from planner_interval
order by grain, sort_no, bucket_key, series_key