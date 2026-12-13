## Street activity by time of day

Regional traffic and the detailed districts' sidewalk crowds follow each game's clock. These are simulated densities. There is no live traffic or pedestrian feed.

New York uses two 2024 datasets from the New York City Department of Transportation, published via NYC Open Data.

- [Automated Traffic Volume Counts](https://data.cityofnewyork.us/Transportation/Automated-Traffic-Volume-Counts/7ym2-wayt) supplied 95,203 nonnegative 15-minute vehicle observations at sampled roads and bridges.
- [Bicycle and Pedestrian Counts](https://data.cityofnewyork.us/Transportation/Bicycle-and-Pedestrian-Counts/ct66-47at) supplied 525,812 nonnegative raw 15-minute pedestrian observations. Bicycle observations are excluded. The publisher reports timestamps in EST.

The game pools all observed dates and locations by recorded hour. Each hour's sum divided by the number of reporting intervals gives a mean per interval. Recorded coverage varies by site and date, and sensor gaps are possible. We use each series' fraction of its peak hourly mean, then scale it to the game's available car and walker pools. Linear interpolation between half-hour points keeps activity continuous at midnight. This represents a typical daily rhythm across sampled sites, with no street-specific forecast or weekday, holiday or daylight-saving adjustments.

NYC Open Data's [public access policy](https://cityofnewyork.github.io/opendatatsm/publicpolicies.html) describes reuse under Administrative Code § 23-502(d). The game includes derived aggregates and gameplay adjustments. The City does not endorse or validate the simulation. Run `bun scene/editions/activity/surveys.mjs` to repeat the two public queries and compare their results against the bundled snapshot.

Beirut and Dubai use authored profiles. They model morning and evening commutes, busier sidewalks near sunset and a midday dip in outdoor walking in Dubai. These are gameplay assumptions. No numeric traffic or pedestrian measurements are attributed to either city.
