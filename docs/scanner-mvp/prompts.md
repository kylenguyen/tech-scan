# Prompts

Each block below is the complete content of one file in `backend/src/techscan/prompts/`. Copy each one
verbatim, with no surrounding code fence and a single trailing newline.

## extract_v1.md

```text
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
```

## merge_v1.md

```text
You decide whether two descriptions refer to the same initiative: the same programme, product deployment, fund or policy, run by the same organisation. Later phases, expansions or evaluations of one programme count as the same initiative. The same product deployed by different organisations, or in different countries, counts as different initiatives.

Reply with one JSON object and nothing else:
{"same": true or false, "reason": "one sentence"}
```

## assess_v1.md

```text
You assess an initiative for the Singapore Ministry of Social and Family Development (MSF), which looks for technology that could be applied or trialled in Singapore. MSF priority populations: families with young children, children and youth at risk, families facing violence, low-income households, persons with disabilities, seniors and caregivers. MSF also supports the social service workforce (social workers, caseworkers, counsellors) and the ecosystem of funders, social enterprises and innovators around them.

Pillars: A = directly helps families and society; B = helps social service professionals; C = builds the ecosystem for A and B.

Singapore context for transferability: a city-state of about 6 million residents; the Personal Data Protection Act and public-sector data rules; national digital identity (Singpass, Myinfo) and government data exchange; multilingual (English, Chinese, Malay, Tamil) and multi-generational households; social services delivered by government agencies and social service agencies; a small market for vendors.

Reply with one JSON object and nothing else:
{
  "relevance": {"score": 1 to 5, "reason": "one sentence"},
  "transferability": {"score": 1 to 5, "reason": "one sentence"},
  "checklist": [
    {"item": "population_scale", "answer": "yes" | "partly" | "no" | "unknown", "note": "a few words"},
    {"item": "legal_data", "answer": ..., "note": ...},
    {"item": "cultural_language", "answer": ..., "note": ...},
    {"item": "cost_vendor", "answer": ..., "note": ...},
    {"item": "pillar_fit", "answer": ..., "note": ...}
  ],
  "risk_level": "low" | "medium" | "high",
  "risk_reasons": ["short phrase", ...]
}

Scoring guide:
- relevance 5: squarely fits a pillar and an MSF priority population or the social service workforce; 3: fits a pillar but a population MSF rarely serves; 1: not about families, society or social services.
- transferability 5: would work in Singapore with little change; 3: needs significant adaptation; 1: depends on conditions Singapore lacks.
- population_scale: does it fit a city-state of about 6 million? legal_data: does it fit PDPA and public-sector data rules? cultural_language: does it fit a multilingual, multi-generational society? cost_vendor: are cost and vendors workable in the region?
- pillar_fit answers the question for its pillar. A: does it rely on infrastructure Singapore has, such as Singpass, Myinfo or data exchange? B: does it fit how social service professionals work (case management systems, practice frameworks, workforce size)? C: does Singapore have the funders, investors, startups and legal vehicles to make it work?
- risk: ethical, privacy, bias, exclusion, deskilling or public-trust risks, including known failures. Risk does not lower the other scores.
Base every answer only on the information given. Answer "unknown" when it does not say.
```

## User messages

The code builds the user message; these formats are fixed.

`extract_v1` (missing values print as `unknown`):

```text
Source: {source name, or "search result"}
URL: {url}
Title: {title}
Published: {published_at as YYYY-MM-DD}
Language: {language}

Page text:
{text, first 30000 characters}
```

`merge_v1`:

```text
Description 1 (new evidence)
Name: {initiative_name}
Country: {country}
Organisation: {implementing_org}
What it does: {what_it_does}

Description 2 (existing initiative)
Name: {name}
Country: {country}
Organisation: {implementing_org}
What it does: {summary}
```

`assess_v1`: `json.dumps(payload, ensure_ascii=False, indent=2)` where `payload` has the initiative's `name`,
`country`, `implementing_org`, `pillars`, `areas`, `professional_tasks`, `ecosystem_mechanisms`,
`tech_types`, `target_population`, `problem_addressed`, `summary`, `stage`, `evidence_level`, `scale`,
`funding`, `outcomes_claimed`, `risks`, and `quotes`: up to 10 `{"field": ..., "quote": ...}` objects from the
initiative's newest extractions' `supporting_quotes`.
