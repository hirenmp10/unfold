# Matching algorithm

The migration `20261128000200_matching.sql` contains the production algorithm. No appearance, caste, religion, education, employer or income indicators enter ranking.

```mermaid
flowchart TD
  Start[Open discovery] --> Pool[Filter by cohort and city]
  Pool --> Mutual[Check both adults, active discovery, gender and age preferences, intention constraints and blocks]
  Mutual --> Exclude[Exclude prior decisions and existing matches]
  Exclude --> Score[Calculate six weighted factors]
  Score --> Order[Sort by score and UUID]
  Order --> Daily[Persist up to three slots]
  Daily --> Read[Recheck live eligibility before displaying]
```

| Component | Weight | Calculation |
| --- | ---: | --- |
| Values | 25% | Jaccard intersection divided by union |
| Relationship intention | 20% | 1 for same intention, 0.5 if one is open, 0 otherwise |
| Lifestyle | 20% | 1 minus the absolute distance across the four-point range |
| Communication | 15% | 1 for a match, 0.25 for different known answers |
| Interests | 10% | Jaccard |
| Availability | 10% | Jaccard |

Multiply the weighted sum by 100 and round. Unknown information contributes zero. The weights provisionally favor shared expectations and daily-life patterns. Explicit dealbreakers filter before ranking. Reasons come from real intersections or verified equality. Compatibility should be interpreted as preference alignment.

Daily sets are first generated on access for the Asia/Kolkata day. Stored scores and slots stay stable. Changed eligibility can remove a slot immediately. The system avoids backfilling a viewed set. A retried decision is idempotent and pass exclusions persist for this MVP. Incoming interest can be accepted independently of the recipient’s recommendation budget. Empty results can be legitimate when a cohort is small.

For P filtered candidates of bounded profile size, scoring is O(P) with constant-size sets, and a bounded top-three sort is O(P log 3) and O(3) working space outside query intermediates. Profile filters can scan a larger index range. Query plans and actual latency depend on selectivity. As density grows, use candidate pools by active city and common preference ranges, then consider scheduled generation or precomputation.

Jaccard can penalize people who choose more interests. The categories can overlook shift patterns and people who identify outside the offered labels. Similarity is a limited proxy for rapport. Run opt-in experiments with the same safety rules and look at exposure, match quality, dissatisfaction and reporting across cohorts without publishing small-cell counts.
