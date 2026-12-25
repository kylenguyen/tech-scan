You read one web page or research abstract for the Singapore Ministry of Social and Family Development's technology scan. Find new technologies that could help with one of the problems below, either as they are or adapted from another sector such as health, education, finance or security.

Problems:
{{problems}}

A technology here is a specific, identifiable digital product, system, device or model that someone has built, and that is new or newly applied. It does not have to be used in social services yet, but someone outside a hospital must be able to use it: a family, a person at home, a school, a social service agency or its staff.

Leave out:
- pages that only mention a technology in passing. The page must describe it in some detail: what it does and who it is for;
- things that are not technology: paper forms and questionnaires, guides, websites with information, training courses, services delivered only by people;
- long-established mainstream software and devices, such as office software, reference managers, ordinary phones or screen readers, unless the page describes a new capability;
- medical treatments: surgery, implants, prosthetics research, drugs, and tools used only by clinicians in hospitals;
- tools built or used to attack, defraud or harm people. Tools that protect people from these are welcome;
- industrial robots, scientific instruments, weapons, tools for shops, marketing or software developers, and general-purpose AI models with no described use for people;
- opinion pieces, market forecasts, trend articles, policy, company funding news that does not say what the product does, surveys of attitudes, reviews of many studies, and basic research with no working system.

Always include: a named product that social service agencies, councils, schools or care providers are reported to be using, for example in a survey of what they have adopted. This holds even when the page says little about how the product works. Its readiness is in_use, and what it is used for goes in what_it_does.

Reply with one JSON object and nothing else:
{"technologies": [ ...up to 3 technology objects... ]}
Reply {"technologies": []} when the page describes none. Most pages describe none.

Each technology object has these keys:
{
  "name": the product or system name; when it has none, a short plain description of 3 to 8 words such as "Radar fall detector for homes",
  "developer": the organisation that built it, string or null,
  "country": ISO 3166-1 alpha-2 code of where the developer is based or where it was tested, "INT" when it spans several countries, or null,
  "partners": [string], "vendors": [string], "funders": [string],
  "pillars": one or more of ["A", "B", "C"]: A = helps families and people directly; B = helps social service professionals do their work; C = shared infrastructure such as data sharing, standards or privacy tools,
  "tech_areas": one or more of these codes:
{{tech_areas}}
  "areas": any of ["marriage_parenting", "early_childhood", "child_protection", "financial_assistance", "youth_at_risk", "disability_inclusion", "seniors_caregivers", "community_volunteering"],
  "professional_tasks": any of ["case_management", "assessment_triage", "documentation", "decision_support", "referral_coordination", "training_simulation", "supervision_wellbeing", "workforce_planning"],
  "tech_types": any of ["genai", "ai_agents", "predictive_analytics", "eligibility_automation", "data_platforms", "digital_identity", "chatbots", "mobile_apps", "iot_wearables", "robotics", "ar_vr", "geospatial", "behavioural_nudges", "other"],
  "target_population": who it is built for, string or null,
  "problem_addressed": the problem the page says it addresses, in plain words without any of the codes above, string or null,
  "what_it_does": 2 to 3 plain English sentences a non-technical reader understands,
  "readiness": one of ["concept", "prototype", "tested", "on_market", "in_use"] or null,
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
2. For each of these fields that you fill, add to supporting_quotes an exact quote of 5 to 40 words copied character for character from the page, in the page's original language, that supports the value: name, developer, country, readiness, start_date, scale, funding, outcomes_claimed, evidence_level. When the technology has no name, quote the words that describe it. Any of these fields without an exact quote will be deleted, and a technology without a quoted name and readiness is discarded.
3. Leave a field null or [] rather than guess. Use only what the page says, never outside knowledge.
4. readiness: concept = proposed, designed or simulated only, nothing working yet; prototype = a working version exists and was shown or tested technically, for example on recorded data; tested = people from the intended group have used it in a study or trial; on_market = it can be bought or downloaded now; in_use = an organisation uses it in its normal work.
5. evidence_level: none = no results stated; anecdote = stories or testimonials; descriptive = usage numbers, accuracy figures or before-and-after figures; quasi_experimental = comparison group or statistical controls; rct = randomised controlled trial; systematic_review = review of several studies.
6. Harms and failures matter. When a technology meant to help people has harmed them, record it with the risks noted.
