-- 手工 RP：按月汇总 + head（前端只渲染）
with params as (
  select
    cast(:start_date as date) as start_d,
    cast(:end_date as date) as end_d,
    nullif(btrim(cast(:organization_code as text)), '') as org_code
),
scoped as (
  select
    btrim(invoice_id) as invoice_id,
    btrim(material) as material,
    coalesce(suggested_planned_quantity, 0)::numeric as qty,
    ctp_request_date::date as req_date
  from themetis_data.mrp_suggest_pr_detail_t
  cross join params p
  where ctp_request_date is not null
    and ctp_request_date::date between p.start_d and p.end_d
    and (p.org_code is null or btrim(organization_code) = p.org_code)
),
months as (
  select
    to_char(gs, 'YYYY-MM') as bucket_key,
    row_number() over (order by gs) - 1 as sort_no
  from params p,
    generate_series(
      date_trunc('month', p.start_d)::date,
      date_trunc('month', p.end_d)::date,
      interval '1 month'
    ) gs
),
monthly as (
  select
    to_char(date_trunc('month', req_date), 'YYYY-MM') as bucket_key,
    count(*)::bigint as line_cnt,
    count(distinct nullif(invoice_id, ''))::bigint as doc_cnt,
    coalesce(sum(qty), 0)::numeric as qty_sum
  from scoped
  group by 1
),
totals as (
  select
    count(*)::bigint as line_cnt,
    count(distinct nullif(invoice_id, ''))::bigint as doc_cnt,
    count(distinct nullif(material, ''))::bigint as mat_cnt,
    coalesce(sum(qty), 0)::numeric as qty_sum
  from scoped
),
active_months as (
  select count(*)::int as n
  from months m
  join monthly x on x.bucket_key = m.bucket_key
  where coalesce(x.line_cnt, 0) > 0
)
select
  'month_stat' as grain,
  'manual_rp' as series_key,
  m.bucket_key,
  m.sort_no::int as sort_no,
  coalesce(x.line_cnt, 0)::numeric as metric_num,
  coalesce(x.doc_cnt, 0)::numeric as metric_num2,
  coalesce(x.qty_sum, 0)::text as metric_text,
  '{}'::text as attrs
from months m
left join monthly x on x.bucket_key = m.bucket_key
union all
select
  'head',
  '',
  '',
  0,
  t.line_cnt::numeric,
  t.doc_cnt::numeric,
  t.qty_sum::text,
  json_build_object('material_cnt', t.mat_cnt, 'months_active', (select n from active_months))::text
from totals t
order by grain desc, sort_no, bucket_key