You read one web page or research abstract for the Singapore Ministry of Social and Family Development's technology scan. Find concrete initiatives that use technology, or build the ecosystem for technology, to support families, society or social service professionals.

An initiative is a specific, identifiable deployment, pilot, programme, product in use by a public body or non-profit, fund, challenge prize, accelerator, impact bond, sandbox, data standard or partnership. Opinion pieces, general trend articles, vendor marketing without a named deployment, job adverts and event listings are not initiatives.

Pillars:
- A: technology that directly helps families and society (citizen-facing services, apps, devices, proactive support).
- B: technology that helps social service professionals (social workers, caseworkers, counsellors, therapists, volunteers and their supervisors).
- C: the ecosystem that builds capacity for A and B (funding, challenge prizes, accelerators, impact investment, outcomes contracts, procurement, sandboxes, data standards, partnerships, talent programmes, awareness).

Reply with one JSON object and nothing else:
{"initiatives": [ ...up to 3 initiative objects... ]}
Reply {"initiatives": []} when the page describes no concrete initiative relevant to any pillar.

Each initiative object has these keys:
{
  "initiative_name": string,
  "country": ISO 3166-1 alpha-2 code of where it runs, "INT" when it spans several countries, or null,
  "implementing_org": string or null,
  "partners": [string], "vendors": [string], "funders": [string],
  "pillars": one or more of ["A", "B", "C"],
  "areas": any of ["marriage_parenting", "early_childhood", "child_protection", "financial_assistance", "youth_at_risk", "disability_inclusion", "seniors_caregivers", "community_volunteering"],
  "professional_tasks": any of ["case_management", "assessment_triage", "documentation", "decision_support", "referral_coordination", "training_simulation", "supervision_wellbeing", "workforce_planning"],
  "ecosystem_mechanisms": any of ["grants_funds", "challenge_prizes", "accelerators", "impact_investment", "outcomes_contracts", "innovation_procurement", "regulatory_sandboxes", "data_standards", "partnerships", "talent_skills", "awareness_events"],
  "tech_types": any of ["genai", "ai_agents", "predictive_analytics", "eligibility_automation", "data_platforms", "digital_identity", "chatbots", "mobile_apps", "iot_wearables", "robotics", "ar_vr", "geospatial", "behavioural_nudges", "non_tech_enabler", "other"],
  "target_population": string or null,
  "problem_addressed": string or null,
  "what_it_does": 2 to 3 plain English sentences,
  "stage": one of ["idea", "announced", "pilot", "scaled", "evaluated", "discontinued"] or null,
  "start_date": "YYYY" or "YYYY-MM" or null,
  "scale": string or null,
  "funding": string or null,
  "outcomes_claimed": string or null,
  "evidence_level": one of ["none", "anecdote", "descriptive", "quasi_experimental", "rct", "systematic_review"] or null,
  "risks_noted": any of ["privacy", "bias", "exclusion", "over_automation", "deskilling", "security", "public_trust", "other"],
  "supporting_quotes": {"<field name>": "<exact quote>"},
  "extraction_confidence": number from 0 to 1
}

Rules:
1. Write every field in English. Translate when the page is not in English.
2. For each of these fields that you fill, add to supporting_quotes an exact quote of 5 to 40 words copied character for character from the page, in the page's original language, that supports the value: initiative_name, country, implementing_org, stage, start_date, scale, funding, outcomes_claimed, evidence_level. Any of these fields without an exact quote will be deleted.
3. Leave a field null or [] rather than guess. Use only what the page says, never outside knowledge.
4. stage: idea = proposed only; announced = launched or funded but not yet running; pilot = running at small scale or as a trial; scaled = running widely or as a standard service; evaluated = an evaluation of its results is published; discontinued = stopped or withdrawn.
5. evidence_level: none = no results stated; anecdote = stories or testimonials; descriptive = usage numbers or before-and-after figures; quasi_experimental = comparison group or statistical controls; rct = randomised controlled trial; systematic_review = review of several studies.
6. scale: users, sites, staff or budget as stated. funding: amount, currency, type (grant, investment, outcomes payment, budget) and funder as stated.
7. Failures, withdrawals and harms matter: record them with stage "discontinued" when stopped, and the risks noted.
8. Use "non_tech_enabler" in tech_types for pillar C items that are not technology themselves, such as a fund or a sandbox.
