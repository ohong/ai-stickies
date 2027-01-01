# Image generation budget

Apply the pack products migration before the image budget migration. Set the single row in `public.image_budget` as a database operator. Defaults allow $5 in free preview commitments and $50 in paid commitments per UTC day. Zero disables new attempts for that pool. Only server workers may reserve capacity. The budget covers app jobs, excluding manual provider scripts.

A new checkout reserves capacity for the full order, including redraws, in the transaction that creates or replaces its terms. If it cannot fit, the transaction rolls back and the shopper can choose a smaller pack. Each buyer can hold capacity for one unpaid checkout at a time. Starting a different checkout releases the previous hold. Unpaid holds stop counting after 30 minutes. A released hold does not cancel a Stripe session. Paid, unrefunded orders retain their remaining holds until midnight UTC.

A free preview reserves one image. Each worker checks actual remaining daily capacity before submitting an attempt, including retries, redraws and work from earlier days. Holds protect admission of new orders. They cannot block an already paid job. A late payment can therefore require a wait for the next daily allowance. Outstanding calls occupy one of 12 slots until settled or 30 minutes old. A busy worker defers its lease. Jobs that reach the daily limit defer to midnight UTC and the five-minute cron resumes them.

Each fal Nano Banana 3 request reserves $0.25 for one 1K image. This is an operator allowance, not a provider-enforced price ceiling. The default free pool admits at most 20 such requests per UTC day. A higher returned cost consumes additional headroom. A lower cost never releases capacity for extra calls. Runway reserves two cents per attempt and allows one more attempt only for a confirmed internal error. Runway's router enforces its own two-credit ceiling. Configure provider-side spending controls independently if an absolute invoice ceiling is required.

`image_spend.reported_usd` records fal's returned usage cost. Missing costs, ambiguous submissions and Runway estimates remain separate from measured charges. The ledger survives session cleanup.

```sql
select (submitted_at at time zone 'UTC')::date as day, paid, provider,
       count(*) as attempts, sum(reported_usd) as measured_usd,
       count(*) filter (where reported_usd is null) as unpriced,
       sum(greatest(reserved_usd, reported_usd)) as charged_to_budget
from public.image_spend
group by 1, 2, 3 order by 1 desc;
```

Reusing a signed-in owner's portrait creates a new completed generation within the original session. The immutable preview and upload stay under that session's cleanup lifecycle. Reuse submits no provider request. The app generates pack reactions from templates and overlays captions after rendering.
