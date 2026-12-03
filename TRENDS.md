# Trend & Opportunity Scoring Formulas (`TRENDS.md`)

> **Important:** All scores produced by this system are **ESTIMATES** (`isEstimated: true`). Without paid analytics APIs, we do **not** have exact Ozon search volume or exact unit sales. Never interpret these relative scores as exact search volume.

All weights below live in MongoDB `Config.trendWeights` (initialized from `DEFAULT_TREND_WEIGHTS` in `server/src/config/constants.js`) and can be tuned at runtime via `PUT /api/config` or the dashboard Settings page without changing code.

---

## Global Edge-Case Rules
1. **Bounded 0–100 scale:** All 4 score types (`query`, `product`, `category`, `opportunity`) are clamped to `0–100` so they are directly comparable across cards and charts in the UI.
2. **Fewer than 2 days of data:** Any query, product, category, or opportunity with fewer than 2 dated observations in the lookback window returns `status: "insufficient_data"`, `score: null`, and `"insufficient data"` instead of a number.
3. **Minimum-baseline threshold (`low confidence`):** Products starting below `minReviewsForGrowth` (default `20` reviews) and Wordstat queries starting below `minShowsForGrowth` (default `100` shows) receive `status: "low_confidence"`, `lowConfidence: true`, `score: null`, and `null` for headline growth percentage to avoid misleading % spikes from tiny baselines.
4. **Missing intermediate days:** Series are sorted and deduplicated by `YYYY-MM-DD`. Deltas compare the earliest and latest available snapshots inside the lookback window (default 7 days) and normalize rates by `daysSpan = max(1, daysBetween(earliest, latest))`.
5. **Division by zero:** Percentage growth uses safe baselines (`baseline > 0 ? delta / baseline * 100 : (delta > 0 ? 100 : 0)`), and all count denominators use `max(1, count)`.
6. **Precision:** Scores are rounded to 1 decimal place (`round1`) to avoid false precision.
7. **Mock data flag:** Scores derived from mock records preserve `isMock: true` so the UI displays a `MOCK DATA` badge.

---

## 1. Rising Query Score (`type: "query"`, bounded `0–100`)
Measures whether a search query is climbing in suggestion/ranking order, appearing consistently, newly discovered, or growing in Wordstat shows (when available from CSV):

- `rankImprovement = earliestPosition - latestPosition` (positive = moved closer to #1)
- `consistency = observationsInWindow / lookbackDays` (0..1)
- `freshnessFactor = 1` if `daysBetween(firstSeenAt, targetDate) <= newQueryDaysThreshold`, else `0`
- `volumeDeltaPct` (when `popularityHint` exists on both endpoints, e.g. Wordstat CSV, and `earliestShows >= minShowsForGrowth`): safe % change clamped to `[-100, 200]`

$$\text{QueryScore} = \text{clamp}\Big(w_{\text{queryRankClimb}} \cdot \text{rankImprovement} + w_{\text{queryConsistency}} \cdot (\text{consistency} \cdot 10) + w_{\text{queryFreshness}} \cdot (\text{freshnessFactor} \cdot 10) + w_{\text{queryVolumeDelta}} \cdot \text{clamp}(\text{volumeDeltaPct}/10, -10, 20),\; 0,\; 100\Big)$$

Default weights: `queryRankClimb=5.0`, `queryConsistency=1.5`, `queryFreshness=2.0`, `queryVolumeDelta=1.0`, `newQueryDaysThreshold=7`, `minShowsForGrowth=100`.

---

## 2. Rising Product Score (`type: "product"`, bounded `0–100`)
Uses **reviews growth** (proxy for recent buyer volume) + **rank improvement** + **rating quality** (when `earliestReviews >= minReviewsForGrowth`):

- `reviewsDelta = latestReviews - earliestReviews`
- `reviewsPerDay = reviewsDelta / daysSpan` (clamped `0..10`)
- `reviewsGrowthPct` = safe % growth (clamped `[-50, 100]`)
- `rankImprovement = clamp(earliestPosition - latestPosition, -10, 10)`
- `ratingBonus = latestRating >= 4.5 ? (latestRating - 4.0) * 10 : 0`

$$\text{ProductScore} = \text{clamp}\Big(w_{\text{productReviewsVelocity}} \cdot \text{clamp}(\text{reviewsPerDay}, 0, 10) + w_{\text{productReviewsPct}} \cdot \text{reviewsGrowthPct} + w_{\text{productRankClimb}} \cdot \text{rankImprovement} + w_{\text{productRatingBonus}} \cdot \text{ratingBonus},\; 0,\; 100\Big)$$

Default weights: `productReviewsVelocity=3.0`, `productReviewsPct=0.25`, `productRankClimb=4.0`, `productRatingBonus=1.5`, `minReviewsForGrowth=20`.

---

## 3. Category Heat Score (`type: "category"`)
Aggregates the top 5 positive query scores and top 5 positive product scores in a category (rolling up child subcategories into parent categories), plus rising breadth:

- `avgQueryScore` = mean of top 5 positive query scores in category (`0` if none)
- `avgProductScore` = mean of top 5 positive product scores in category (`0` if none)
- `risingBreadth = count(queries with delta > 0) + count(products with reviewsDelta > 0)`

$$\text{CategoryHeat} = w_{\text{categoryQueryHeat}} \cdot \text{avgQueryScore} + w_{\text{categoryProductHeat}} \cdot \text{avgProductScore} + w_{\text{categoryBreadth}} \cdot \text{risingBreadth}$$

Default weights: `categoryQueryHeat=0.45`, `categoryProductHeat=0.45`, `categoryBreadth=2.5`.

---

## 4. Opportunity Score (`type: "opportunity"`)
Identifies niches/categories where **estimated demand is high** while **competition is low**:

- `demandIndex = clamp(CategoryHeat, 0, 100)`
- `highReviewShare = count(products with reviews >= highReviewThreshold) / max(1, totalProducts)`
- `logReviewsFactor = clamp(log10(1 + avgReviews) / 4, 0, 1)`
- `establishedTopShare = count(top 10 products with reviews >= highReviewThreshold) / max(1, top10Count)`
- `competitionIndex` (0..100) = weighted average of `highReviewShare`, `logReviewsFactor`, and `establishedTopShare` multiplied by 100:

$$\text{CompetitionIndex} = 100 \cdot \frac{w_1 \cdot \text{highReviewShare} + w_2 \cdot \text{logReviewsFactor} + w_3 \cdot \text{establishedTopShare}}{w_1 + w_2 + w_3}$$

$$\text{OpportunityScore} = w_{\text{opportunityDemand}} \cdot \text{demandIndex} - w_{\text{opportunityCompetitionPenalty}} \cdot \text{CompetitionIndex}$$

Default weights: `opportunityDemand=1.0`, `opportunityCompetitionPenalty=0.65`, `highReviewThreshold=500`, `compHighReviewShare=0.45`, `compLogReviews=0.35`, `compTopEstablishedShare=0.20`.

### Tuning Tips
- Want to prioritize **new/fast-climbing keywords**? Increase `queryFreshness` and `queryRankClimb`.
- Want to focus on **established sales velocity** over rank movement? Increase `productReviewsVelocity` and lower `productRankClimb`.
- Want stricter filtering against crowded categories? Increase `opportunityCompetitionPenalty` (e.g., `0.85`) or lower `highReviewThreshold` (e.g., `300`).
