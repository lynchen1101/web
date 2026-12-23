select
  d.grain,
  d.series_key,
  d.bucket_key,
  d.sort_no,
  d.metric_num,
  d.metric_num2,
  d.metric_text,
  d.attrs::text as attrs
from themetis_report.mpo_mrp_accuracy_detail d
where d.filter_start_date <= cast(:end_date as date)
  and d.filter_end_date >= cast(:start_date as date)
  and (
    d.grain = 'org_code'
    or d.series_key = cast(:series_key as text)
  )
order by d.grain, d.sort_no, d.bucket_key, d.series_key;