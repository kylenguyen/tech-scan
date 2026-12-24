// Fills a scratch Tech Scan database with fake initiatives for UI review.
const R = new URL("../../../backend/", import.meta.url).href;
const B = `${R}src`;
const { openDb, initDb, closeDb } = await import(`${B}/db/index.ts`);
const S = await import(`${B}/db/schema.ts`);
const { createUser } = await import(`${B}/auth.ts`);
const { eq } = await import(`${R}node_modules/drizzle-orm/index.js`);
const { buildQueue, weekStartFor } = await import(`${B}/queue.ts`);

const db = openDb(process.argv[2]);
initDb(db);
createUser(db, "kyle", "reviewpass1", "reviewer");
createUser(db, "vera", "viewpass12", "viewer");

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const some = <T,>(a: readonly T[], n: number) => [...a].sort(() => rnd() - 0.5).slice(0, n);
const now = new Date("2026-12-24T03:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400e3);

const src = db.insert(S.sources).values([
  { name: "GovInsider", url: "https://govinsider.example/feed", country: "INT", language: "en", tier: 1, pillars: ["A","B","C"] },
  { name: "Nesta blog", url: "https://nesta.example/feed", country: "GB", language: "en", tier: 1, pillars: ["C"] },
  { name: "Digital NSW", url: "https://digital.nsw.example/feed", country: "AU", language: "en", tier: 2, pillars: ["B"] },
  { name: "Apolitical", url: "https://apolitical.example/feed", country: "INT", language: "en", tier: 2, pillars: ["A","B"] },
]).returning().all();

const names = [
  ["Family Hub AI Navigator","GB","Camden Council"],["CaseNote Copilot for Social Workers","AU","NSW Department of Communities and Justice"],
  ["Early Years Screening App","FI","Finnish Institute for Health and Welfare"],["Predictive Risk Model for Child Welfare","US","Allegheny County DHS"],
  ["Caregiver Respite Matching Platform","NL","Gemeente Utrecht"],["Youth Mentoring Chatbot \"Ally\"","CA","Youth Services Bureau Ottawa"],
  ["Benefits Eligibility Auto-Enrolment","EE","Estonian Social Insurance Board"],["VR Training for Child Protection Interviews","GB","University of Kent with Kent County Council"],
  ["Seniors Fall-Detection Sensor Pilot","JP","Kanagawa Prefecture"],["Social Prescribing Data Exchange","GB","NHS England"],
  ["Outcomes Fund for Family Resilience","US","Social Finance US"],["Disability Services Digital Identity Wallet","AU","Services Australia"],
  ["GovTech Challenge: Reducing Caseworker Admin","KR","Ministry of Health and Welfare"],["Parenting Nudges via SMS","US","Ready4K / ParentPowered"],
  ["Community Volunteer Matching App","DE","Stadt Hamburg"],["AI Triage for Domestic Violence Hotlines","NZ","Ministry of Social Development"],
  ["Regulatory Sandbox for Care Tech","GB","Care Quality Commission"],["Multilingual Welfare Assistant","CA","Service Canada"],
  ["Supervision Wellbeing Check-ins for Social Workers","IE","Tusla Child and Family Agency"],["Geospatial Child Poverty Mapping","IN","NITI Aayog"],
  ["Robotic Companions in Aged Care","DK","Odense Municipality"],["Financial Coaching Platform for Low-Income Families","US","Change Machine"],
  ["Integrated Case Management Cloud Platform","SE","Stockholm City"],["AI Agent for Referral Coordination","AU","Victorian Department of Families"],
  ["Philanthropic Data Collaborative for Youth","INT","Global Partnership for Sustainable Development Data"],["Kinship Care Support App","GB","Kinship charity"],
  ["Accelerator for Social Care Startups","FR","Station F / Fondation Avril"],["Automated Transcription for Home Visits","NL","Jeugdbescherming Amsterdam"],
  ["Inclusive Playground Sensor Network","ES","Barcelona City Council"],["Youth Offending Risk Dashboard","GB","Youth Justice Board"],
  ["Digital Family Service Centre","TW","Ministry of Health and Welfare"],["Early Childhood Developmental Tracker","CL","Chile Crece Contigo"],
  ["Elder Abuse Detection via Banking Data","AU","Commonwealth Bank"],["Mental Health First Aid Chatbot for Caregivers","US","AARP"],
  ["Social Worker Workforce Planning Model","NO","NAV"],["Challenge Prize: Loneliness in Later Life","GB","Nesta Challenges"],
  ["Open Referral Data Standard Adoption","US","Open Referral Initiative"],["Smart Home Support for Adults with Disabilities","CA","Ontario Ministry of Children"],
  ["Single Parent Benefits Navigator","IE","Department of Social Protection"],["LLM-based Case Summary Tool","FI","City of Helsinki"],
] as const;

const stages = ["idea","announced","pilot","pilot","scaled","evaluated"];
const labelsCycle = ["shortlist","file","not_relevant","trial_candidate","file", null, null];
const techs = ["genai","ai_agents","predictive_analytics","chatbots","mobile_apps","data_platforms","iot_wearables","ar_vr","behavioural_nudges"];
const areas = ["marriage_parenting","early_childhood","child_protection","seniors_caregivers","youth_at_risk","disability_inclusion","financial_assistance"];
const tasks = ["case_management","documentation","assessment_triage","referral_coordination","training_simulation","supervision_wellbeing"];
const mechs = ["grants_funds","challenge_prizes","outcomes_contracts","regulatory_sandboxes","data_standards","accelerators"];
const suggestions = ["shortlist","file","not_relevant","trial_candidate","file","shortlist"];

names.forEach(([name, country, org], i) => {
  const pillars = some(["A","B","C"], 1 + Math.floor(rnd() * 2)).sort();
  const sc = { relevance: 1+Math.floor(rnd()*5), novelty: 1+Math.floor(rnd()*5), evidence: 1+Math.floor(rnd()*5), maturity: 1+Math.floor(rnd()*5), transferability: 1+Math.floor(rnd()*5) };
  const priority = Math.round((sc.relevance*0.3+sc.novelty*0.2+sc.evidence*0.2+sc.maturity*0.15+sc.transferability*0.15)*10)/10;
  const firstSeen = i < 22 ? daysAgo(Math.floor(rnd()*3)) : daysAgo(7 + Math.floor(rnd()*80));
  const label = i >= 22 ? labelsCycle[i % labelsCycle.length] : null;
  const stage = pick(stages);
  const ini = db.insert(S.initiatives).values({
    name, country, implementing_org: org,
    summary: `${org} runs ${name.toLowerCase()} to help ${pillars.includes("B") ? "frontline social service professionals spend less time on administration and more on clients" : "families reach support earlier and with fewer handoffs"}. The ${stage} covers several districts and reports early results from its first year of operation, with an evaluation planned for 2027.`,
    problem_addressed: "Families and practitioners face fragmented services, long waits and duplicated paperwork across agencies.",
    target_population: pick(["Low-income families with children under 6","Frontline social workers and case managers","Seniors living alone and their caregivers","Young people aged 12–21 in contact with services","Adults with disabilities and their families"]),
    pillars,
    areas: pillars.includes("A") ? some(areas, 2) : [],
    professional_tasks: pillars.includes("B") ? some(tasks, 2) : [],
    ecosystem_mechanisms: pillars.includes("C") ? some(mechs, 1) : [],
    tech_types: some(techs, 1 + Math.floor(rnd()*2)),
    partners: some(["Microsoft","Local universities","Red Cross","Barnardo's","City health board"], 2),
    vendors: rnd() > 0.5 ? [pick(["Palantir","Salesforce","Accenture","A local startup","OpenAI"])] : [],
    funders: rnd() > 0.5 ? [pick(["National lottery fund","Bloomberg Philanthropies","EU Horizon","Ministry budget"])] : [],
    risks: some(["privacy","bias","exclusion","over_automation","deskilling","public_trust"], 1 + Math.floor(rnd()*2)),
    stage, evidence_level: pick(["anecdote","descriptive","quasi_experimental","rct"]),
    start_date: pick(["2024-03","2025-01","2025-09","2026-02"]), scale: pick(["3 districts, ~2,000 families","120 social workers","National rollout","Single-site pilot"]),
    funding: pick(["£1.2m over 2 years","AUD 4.5m","Not disclosed","€800k grant"]),
    outcomes_claimed: pick(["30% less time on case notes","Referral wait cut from 21 to 9 days","Reached 40% more eligible families","No outcomes reported yet"]),
    scores: sc,
    score_reasons: { relevance: "Directly matches a pillar priority area.", novelty: "Few comparable programmes in the region.", evidence: "Only self-reported results so far.", maturity: "Operating as a funded pilot.", transferability: "Similar data and legal setup in Singapore." },
    checklist: [
      { item: "population_scale", answer: pick(["yes","partly","no","unknown"]), note: "Target group size is comparable." },
      { item: "legal_data", answer: pick(["yes","partly","no","unknown"]), note: "Depends on data-sharing agreements." },
      { item: "cultural_language", answer: pick(["yes","partly","unknown"]), note: "English-first; multilingual support planned." },
      { item: "cost_vendor", answer: pick(["yes","partly","no"]), note: "Vendor operates in APAC." },
      { item: "pillar_fit", answer: pick(["yes","partly"]), note: "Fits pillar goals." },
    ],
    risk_level: pick(["low","medium","high"]),
    risk_reasons: ["Uses sensitive case data", "Model decisions may be hard to explain to families"].slice(0, 1 + Math.floor(rnd()*2)),
    priority,
    suggested_label: suggestions[i % suggestions.length],
    suggested_confidence: Math.round((0.55 + rnd()*0.4)*100)/100,
    suggested_reason: pick(["Strong pillar fit with early outcome data.","Interesting but evidence is thin; keep on file.","Commercial product announcement, not an initiative.","Mature, evaluated and transferable to Singapore."]),
    label, labelled_at: label ? daysAgo(3) : null,
    needs_scoring: false, first_seen_at: firstSeen, updated_at: firstSeen,
  }).returning().get();

  const nDocs = 1 + Math.floor(rnd()*3);
  for (let d = 0; d < nDocs; d++) {
    const s = pick(src);
    const doc = db.insert(S.documents).values({
      url: `https://${s.name.toLowerCase().replace(/[^a-z]/g,"")}.example/articles/${ini.id}-${d}-${name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`,
      source_id: s.id, title: d === 0 ? `${org} launches ${name}` : `Update: ${name} reports first-year results`,
      published_at: daysAgo(2 + d*20), fetched_at: daysAgo(1 + d*20), language: "en", status: "extracted",
      snapshot_path: d === 0 ? `snap-${ini.id}.html` : null,
    }).returning().get();
    db.insert(S.extractions).values({
      document_id: doc.id, initiative_id: ini.id, model: "deepseek-flash", prompt_version: "extract_v1",
      data: { supporting_quotes: {
        initiative_name: `"${name}" will be available to residents from next month, the council said.`,
        implementing_org: `The programme is led by ${org} with support from local partners.`,
        outcomes_claimed: "Early figures suggest staff spend about a third less time on paperwork each week.",
        ...(d === 0 ? { stage: "The pilot runs across three districts until the end of 2027." } : {}),
      } },
    }).run();
    if (d > 0) db.insert(S.initiativeEvents).values({ initiative_id: ini.id, kind: "evidence_added", document_id: doc.id, occurred_at: daysAgo(1 + d*20) }).run();
  }
  db.insert(S.initiativeEvents).values({ initiative_id: ini.id, kind: "first_seen", to_stage: stage, occurred_at: firstSeen }).run();
  if (label === "shortlist" || label === "trial_candidate") {
    db.insert(S.initiativeEvents).values({ initiative_id: ini.id, kind: "stage_change", from_stage: "pilot", to_stage: "scaled", occurred_at: daysAgo(2) }).run();
    db.update(S.initiatives).set({ stage: "scaled" }).where(eq(S.initiatives.id, ini.id)).run();
  }
  if (label) db.insert(S.labels).values({ initiative_id: ini.id, user_id: 1, label, suggested_label: ini.suggested_label, reason_code: label !== ini.suggested_label ? "weak_evidence" : null, note: label === "shortlist" ? "Worth a call with the team in Q1." : null, created_at: daysAgo(3) }).run();
});

db.insert(S.runs).values([
  { started_at: daysAgo(1.1), finished_at: daysAgo(1.05), status: "success", stats: { fetched: 212, extracted: 38 } },
]).run();

const ws = weekStartFor(now, "Asia/Singapore");
console.log("queued", buildQueue(db, ws, 20, rnd));
closeDb(db);
