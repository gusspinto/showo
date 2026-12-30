# Ecosystem bundling for upsell: patterns and examples (career-tech + cross-industry)

## What is the "hook feature → paid fix" pattern called, and 3-5 documented examples

### Takeaway
This is the standard freemium/"diagnostic-to-treatment" pattern: a free feature that surfaces a problem or hits a usage limit at the exact moment of need, paired with a paid tier that resolves it. It's well documented in SaaS freemium literature (Amplitude, a16z, HubSpot) and in agency "free audit" sales models, though hard conversion-lift numbers are scarce and mostly vendor-reported.

### Cited Findings
- Amplitude's freemium guidance: a free feature is worth keeping free if it helps acquire, activate, or retain customers; everything else should be paid — i.e., the free tier is designed as a hook, not charity — [Amplitude](https://amplitude.com/blog/freemium-model-strategies.md)
- The core upsell trigger named across sources is a "limit moment": the user hits a feature, capacity, or usage limit that blocks something they now want to do, at which point a personalized upgrade prompt should appear — but prompts shown too often risk churn — [a16z](https://a16z.com/how-to-optimize-your-free-tier-freemium/)
- "Reverse trial" is a named variant: new users get full premium access for a few days, then get downgraded to free — which both demonstrates the paid value and creates a loss-aversion moment — [a16z](https://a16z.com/how-to-optimize-your-free-tier-freemium/)
- Benchmarks (directional, vendor-sourced): typical SaaS free-to-paid conversion is 2-5%, strong performers 8%+; B2B SaaS freemium conversion is generally "low single digits" — [Amplitude](https://amplitude.com/blog/freemium-model-strategies.md); [Paddle](https://www.paddle.com/recur/all/state-of-freemium)
- Grammarly is a concrete, well-documented example: free tier does spelling/grammar/punctuation/conciseness AND a tone *detector* that diagnoses tone but gives no actionable fix; Premium/Pro unlocks tone-adjustment rewrites, full-sentence rewrites, and "engagement/delivery" suggestions — the free tier literally diagnoses the problem (bad tone) and the paid tier is the fix — [Grammarly](https://www.grammarly.com/premium); [Paddle teardown](https://paddle.com/blog/grammarly-pricing-page-teardown); [ThemeIsle](https://themeisle.com/blog/grammarly-free-vs-premium/)
- Agency "free audit → paid fix" model: free audits work as lead-gen when the pitch centers on the prospect's business impact (not a generic report) and the free scope is deliberately narrow, with deeper diagnosis reserved for a paid phase; a common failure mode is audits that read as a sales funnel rather than real diagnosis, which kills trust and conversion — [Insites](https://insites.com/blog/why-your-free-audits-arent-turning-into-paid-work/); [Leadsie](https://www.leadsie.com/blog/how-agencies-audit-prospective-clients); [AutomateScale](https://automatescale.pages.dev/assets/pdfs/automatescale-9step-funnel-audit.pdf)
- Duolingo: widely cited by practitioners (RevenueCat podcast summary) as "one of the clearest examples of freemium done right," combining a free core loop with a reverse-trial-like mechanic and a streak system that is a core mechanic (not bolted-on retention), which creates sunk-cost pressure that nudges toward subscription — [RevenueCat/Sub Club](https://www.revenuecat.com/blog/growth/cem-kansu-duolingo-sub-club-podcast-2026.md); [Duolingo blog on streak design](https://blog.duolingo.com/streak-milestone-design-animation)

### Inferences
- The pattern name to use internally: "diagnose free, fix paid" — the free feature's entire job is to produce a specific, personal, undeniable finding (an error, a gap, a score) that the user cannot ignore, and the paid feature is the only path to resolve exactly that finding. Generic free value (without a specific finding) converts far worse than a free diagnostic that names a problem.
- For Showo, the "portfolio score" / `/auditoria-portfolio` already being built (per project tasks) is exactly this hook: free score + specific gaps → paid fix tools. This is the highest-leverage lever available right now, more than any new feature.

### Gaps
- No peer-reviewed or rigorously audited conversion-lift numbers for the "free diagnostic → paid fix" model specifically (only vendor blogs and agency case studies — directional, not verified).
- No data found specifically quantifying Grammarly's or Duolingo's free-to-paid conversion rate (companies don't publish this cleanly).

---

## Which feature combinations are commonly bundled in career/professional-development software, and which are rare

### Takeaway
The dominant, well-established bundle in career tools is **resume/profile + job-application tracking + AI writing assistance**, usually wrapped with basic analytics (resume score, keyword match). Networking/outreach, salary negotiation, interview prep, and skill-gap analysis are sold as thinner, less mature add-ons; genuine mentorship/human-coaching bundled into a career SaaS subscription is rare and usually kept separate (marketplace or one-off purchase) rather than inside the core subscription.

### Cited Findings
- Teal (direct career-tech comparable to Showo) bundles: free tier = unlimited resumes, unlimited job tracking via Chrome extension, basic resume builder; paid tier (Teal+) = unlimited AI resume analysis, unlimited keyword matching, unlimited AI access — i.e., the paid upsell is "more/unlimited AI-driven optimization of the same artifacts you already built for free," not a new category of feature — [Teal pricing reviews](https://blog.loopcv.pro/teal-hq-review/amp/); [Frontdesk Review](https://frontdeskreview.com/software/resume-builders/teal/)
- LinkedIn Premium Career bundles AI profile enhancements, job-match insights, advanced search filters, and LinkedIn Learning course access; salary insights were bundled into Premium historically (2017 announcement: "Premium gives access to LinkedIn Salary without having to contribute your own salary information") but current Premium Career marketing pages do not clearly list salary insights anymore, so that bundle element may have been dropped or absorbed elsewhere — [LinkedIn blog 2017](https://blog.linkedin.com/2017/february/9/whats-new-with-linkedin-premium); [Premium Career page](https://premium.linkedin.com/careers/career)
- No reliable source found bundling true human mentorship/coaching directly inside a self-serve career SaaS subscription tier — coaching tends to appear either as a separate one-time purchase (e.g., Teal competitor "Scale.jobs" sells an "Ultimate Bundle" one-time package rather than subscription-tiered coaching) or outside the product entirely — [Scale.jobs via Toolradar](https://toolradar.com/tools/teal-hq/pricing)

### Inferences
- "Build once" artifacts (resume, profile, portfolio) are the natural free/entry layer because they're one-time-effort and shareable (viral loop); "use repeatedly" layers (tracking, AI rewriting, keyword matching) are the natural paid layer because they're recurring-value and hard to get "done" with once, which is why nearly every career tool charges for the repeat-use layer, not the one-time-build layer.
- Rare/underexplored combination: portfolio/resume (build-once) + recurring career-progress tracking that isn't just "job applications" but skill growth over time — this is closer to what Showo's diary/journal/project-activity data already captures, which none of the English-language career tools found here seem to do well.

### Gaps
- Could not find a documented case of a career-tech product successfully bundling salary negotiation coaching with resume/portfolio tools as a paid tier — this combination appears absent from major players searched (Teal, LinkedIn), suggesting either it's untested or it doesn't convert well; no direct evidence either way.
- Did not find specific data on Glassdoor's or Handshake's current bundling structure (searches focused on Teal/LinkedIn/Noom/Whoop/YNAB per time constraints) — flagging as unresearched, not as "doesn't exist."

---

## Connecting "build once" (portfolio/resume) with "use repeatedly" (tracking/coaching) — design examples

### Takeaway
The clearest cross-industry analog found is Noom's 2026 move to bundle a wearable (continuous/repeated data: sleep, HR, HRV) directly into its existing behavior-change *program* (the repeated-engagement product), explicitly because the program had "extensive data and interventions around food and activity but comparatively little insight into sleep" — i.e., they identified a repeated-use data gap adjacent to their core loop and closed it with a new connected feature rather than a bolt-on app.

### Cited Findings
- Noom Band (wearable) is being bundled at no extra cost into Noom's enterprise obesity-care programs starting early 2027, explicitly to feed sleep, activity, heart rate, and HRV trends "directly into Noom's... behavior-change system" — the design intent is explicitly connective tissue, not a separate product — [Noom press release](https://www.noom.com/in-the-news/noom-bundles-new-wearable-noom-band-at-no-extra-cost/)
- Noom executives stated the rationale directly: "Noom has extensive data and interventions around food and activity but comparatively little insight into sleep," and under 10% of members already owned a sleep-tracking wearable (Oura, Whoop, Fitbit) — meaning the bundle targets a real, measured gap in their own usage data, not a guess — [FierceHealthcare](https://www.fiercehealthcare.com/health-tech/hlth26-noom-expands-metabolic-health-strategy-new-wearable-noom-band)
- Noom's own sleep intervention trial data (13 extra minutes of sleep/night in one group) is self-reported and explicitly flagged by Noom as "not peer-reviewed" — a caution to apply to any vendor's own impact claims — [Noom](https://www.noom.com/in-the-news/noom-bundles-new-wearable-noom-band-at-no-extra-cost/)
- Duolingo's streak is the clearest documented example of connective tissue design in a non-fitness app: the streak isn't a separate "engagement feature," it's described by a design teardown as foundational to the core learning loop itself, and streak-length directly correlates (per a former Duolingo CPO's public comments) with willingness to pay to protect it — [Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/streaks); [Duolingo blog](https://blog.duolingo.com/streak-milestone-design-animation)

### Inferences
- The design principle that recurs: connective tissue works when the repeated-use feature consumes/depends on data the build-once artifact already contains (Noom's wearable feeds the same behavior model the food logging already feeds; Teal's AI analysis re-scores the same resume you already built), rather than being a parallel, separately-fed feature. A disconnected "bolted on" feature is one where the two systems don't actually share state.
- For Showo specifically: the portfolio (build-once) already generates a lot of state (score, sections completed, diary entries triggered automatically per the project's own `autoJournal.js` system per internal docs) — the natural "repeated use" layer is something that reads and acts on that same state (e.g., recurring prompts to fill specific portfolio gaps, application tracking that references specific portfolio sections as "evidence" to attach), not a generic separate to-do list.

### Gaps
- Could not find a case study of a portfolio-builder or resume tool specifically designing this kind of state-sharing connective tissue (most of what's documented is fitness/health apps) — this is a genuine underexplored niche in career-tech, which is itself a useful signal (first-mover opportunity, not proof it won't work).

---

## What features get dropped/deprioritized by successful products, and why (cautionary signal) — including a feature-removal case study

### Takeaway
The best-documented "removal helped focus" case is Mint's shutdown/absorption into Credit Karma — not a removal-for-focus story but a cautionary tale about a different failure mode: Mint's ad/referral-based free model (roughly $2-3 revenue per user) couldn't survive against subscription competitors, suggesting loosely-coupled "free forever with ads" bundles are a dead end in personal finance/career-adjacent SaaS. For deliberate feature removal, LiveChat (2006-era) is the clearest documented example: facing feature bloat, they concluded that *trimming* features would be "only cosmetic" and instead moved to *tailoring* each customer's experience — a nuance worth noting (the lesson isn't always "delete features," sometimes it's "stop showing all features to all users").

### Cited Findings
- Mint shut down January 1, 2024, with users migrated to Credit Karma; a Sacra analysis estimated Mint's revenue at roughly $2-3 per user, built on referrals/ads rather than subscriptions — a structural reason it couldn't be sustained as a standalone business even with massive usage — [YNAB blog](https://www.ynab.com/blog/ynab-vs-mint-a-better-way-to-manage-money); [Sacra](https://sacra.com/research/why-mint-failed)
- LiveChat, facing feature bloat by 2006, concluded trimming existing features would be "only cosmetic" and instead pursued tailoring the experience per customer segment — i.e., the fix for feature overload wasn't deletion but conditional visibility — [Product Compass / case summary](https://www.productcompass.pm/p/your-guide-to-feature-detox-simplify)
- A frequently-cited (though not independently re-verified here) industry figure: a 2002 Standish Group study is widely repeated as finding 64% of software features are "never or rarely used," and a separately-cited Pendo-linked figure claims only ~12% of features in a typical product are used regularly — both should be treated as repeated folklore stats, not verified primary data — [Standish/Pendo citations via Indie Hackers](https://www.indiehackers.com/post/what-if-i-delete-50-of-my-features-f81cbfa4eb)
- Monarch Money (a YNAB/Mint-adjacent competitor) reportedly reached ~$100M ARR in Sept 2026, up 67% from $60M at end of 2025, per third-party analyst estimate — cited as evidence that a focused, subscription-only (non-bundled, non-ad-supported) personal-finance product can scale fast in the post-Mint vacuum, reinforcing the "ad-supported sprawl loses to focused subscription" lesson — [Sacra](https://sacra.com/research/monarch-money)

### Inferences
- The actual cautionary signal for Showo is not "cut features" in the literal sense but "don't try to monetize via ads/referrals/breadth once you have a subscription-capable core" — Mint's failure mode was business-model dilution (free+ads, no clear upgrade path), not feature bloat per se.
- A second, softer signal from LiveChat: if Showo ever feels "cluttered" as features accumulate (canvas customization, portfolio score, diary, application tracking, etc., per existing CLAUDE.md context), the fix demonstrated by LiveChat is segment-based visibility (show each feature to the user segment that needs it, hide the rest) rather than deleting features outright — consistent with Showo's own internal lessons-learned file about gating/filters silently killing adoption when scoped too narrowly.

### Gaps
- Could not find a documented example of a *career-tech* company specifically (not fitness/finance) removing a feature and reporting the business result — this is a genuine gap; the evidence here is cross-industry analogy, not career-tech-specific.
- No quantified "before/after" conversion or retention data tied to LiveChat's segment-tailoring change — the case is qualitative only.

---

## Data on conversion-rate lift from bundling vs. selling separately

### Takeaway
Hard, independently-verified lift numbers are scarce; the most concrete figure found is from Lenny's Newsletter/SaaS pricing research: companies using value-metric pricing (a close cousin of smart bundling — charging by the unit of value delivered, which is what makes bundles feel coherent rather than arbitrary) grow roughly 2x faster, with half the churn and 2x the expansion revenue, versus flat-fee companies. a16z's bundling piece gives qualitative guidance (what to track) but no specific percentage lift, and explicitly warns that *over*-bundling can cut revenue and margin.

### Cited Findings
- Lenny's Newsletter (SaaS pricing strategy): value-metric pricing correlates with ~2x growth rate, ~50% lower churn, and ~2x expansion revenue compared to flat-fee pricing — [Lenny's Newsletter](https://www.lennysnewsletter.com/p/saas-pricing-strategy?s=r)
- a16z: bundling can drive cross-sell/upsell, but overuse "can cut revenue and margins"; recommended metrics to track when testing a bundle are attach rate, ARPU, net expansion, and churn for bundled vs. single-product customers over a 3-month window — [a16z](https://a16z.com/when-how-should-you-bundle-your-products/)
- Insight Partners: cross-selling to an existing customer base is framed as a more durable expansion lever than repeated price increases on the same product — [Insight Partners](https://www.insightpartners.com/ideas/put-the-fries-down-what-do-saas-and-fast-food-chains-have-in-common/)
- A caution on seat-based bundling specifically (relevant if Showo ever considers team/school bundles): one source notes that bundling a minimum seat count into an upgrade can price out small teams (2-5 seats) entirely, killing the upgrade rather than helping it — [Ventureharbour, via freemium search](https://ventureharbour.com/saas-free-to-paid-upselling/)

### Inferences
- The clearest actionable number for Showo's own tracking: if/when a bundled tier launches, measure attach rate + 3-month net expansion + churn for bundle buyers vs. single-feature buyers, exactly as a16z recommends — this is testable with Showo's own Supabase `billing_events`/plan data once a bundle exists, and matches the kind of rigor already expected per Showo's internal engineering rules (never assume a metric, verify against real data).

### Gaps
- No source gave a clean "bundled $X vs. unbundled sum of parts, conversion rate was Y% higher" statistic for a comparable B2C SaaS — this specific ask (conversion lift from bundling vs. separate sale) is underdocumented publicly; most available data (Lenny's, a16z) is about pricing *model* (value-metric vs flat fee) rather than bundling specifically, which is a related but distinct question. Flagging this as the weakest-evidenced key question in this report.
