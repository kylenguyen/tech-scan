// Made-up data for the design walkthrough: 6 weekly lists, 134 invented sources and the 51 real technology names.
// Usage, from the repo root: node docs/design-improvements/walkthrough/seed.ts <new folder> [--empty]
// Every publisher, publication and address is invented. --empty makes only the accounts.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createUser } from "../../../backend/src/auth.ts";
import { closeDb, initDb, openDb } from "../../../backend/src/db/index.ts";
import { feeds, listEntries, publications, publishers, runs, technologies } from "../../../backend/src/db/schema.ts";
import { loadRegister } from "../../../backend/src/seed/register.ts";
import { weekStartFor } from "../../../backend/src/week.ts";

const folder = process.argv[2];
if (!folder) throw new Error("Usage: node seed.ts <new folder> [--empty]");
const path = join(folder, "techscan.db");
if (existsSync(path)) throw new Error(`${path} already exists`);
mkdirSync(folder, { recursive: true });

const DAY = 86_400_000;
const now = new Date();
const ago = (days: number) => new Date(now.getTime() - days * DAY);
const db = openDb(path);
initDb(db);
createUser(db, "reviewer", "walkthrough-demo", "reviewer");
createUser(db, "viewer", "walkthrough-demo", "viewer");
if (process.argv.includes("--empty")) {
  closeDb(db);
  process.exit(0);
}

// Technologies come from the real register. Its publishers are replaced by invented ones.
loadRegister(db);
db.delete(feeds).run();
db.delete(publishers).run();

const PLACES = ["Northfield", "Harbour", "Alder Bay", "Kestrel", "Linden", "Marrow Hill", "Oakmere", "Port Selby", "Quill",
  "Rowan", "Sable Point", "Tamsin", "Umber", "Vale"];
const KINDS: [string, string][] = [["University", "university"], ["Institute of Technology", "research_institute"],
  ["Cyber Agency", "government"], ["Journal of Engineering", "journal"], ["Times", "media"], ["Research Council", "government"],
  ["Robotics Laboratory", "research_institute"], ["Standards Forum", "international_body"], ["Labs", "company_research"]];
const COUNTRIES = ["US", "GB", "JP", "KR", "CN", "DE", "FR", "SG", "CH", "NL", "CA", "TW"];
type Source = { id: number; name: string; type: string; country: string };
const sources: Source[] = [];
function addSource(name: string, type: string, country: string, note: string | null, feed: object, count = 1): void {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, "-");
  const row = db.insert(publishers)
    .values({ name, homepage: `https://${slug}.example/news`, type, country, language: "en", note }).returning().get();
  for (let i = 0; i < count; i++) {
    db.insert(feeds).values({ publisher_id: row.id, url: `https://${slug}.example/rss-${i}.xml`, kind: "feed",
      created_at: ago(120), last_polled_at: ago(0.2), last_new_at: ago(2), ...feed }).run();
  }
  sources.push({ id: row.id, name, type, country });
}
let n = 0;
for (const [kind, type] of KINDS) {
  for (const place of PLACES) {
    if (sources.length >= 124) break;
    const note = type === "company_research" ? "Company research lab. Claims need a second source" : null;
    addSource(`${place} ${kind}`, type, COUNTRIES[n++ % COUNTRIES.length], note, { last_new_at: ago((n * 7) % 30) });
  }
}
addSource("Lowland National Laboratory", "research_institute", "US", null, { last_error: "HTTP 403 for https://lowland-national-laboratory.example/rss-0.xml", last_new_at: null });
addSource("Fenwick AI Institute", "research_institute", "CA", null, { last_error: "HTTP 403 for https://fenwick-ai-institute.example/rss-0.xml", last_new_at: ago(41) });
addSource("Stonebridge University of Applied Sciences and Advanced Interdisciplinary Engineering Research", "university", "DE", "Three news feeds, one for each faculty", { last_error: "Timeout after 30 s for https://stonebridge-university-of-applied-sciences-and-advanced-interdisciplinary-engineering-research.example/faculty/engineering/news/feed/rss.xml?lang=en&format=full", last_new_at: ago(70) }, 3);
addSource("Birch Royal Institute", "university", "SE", null, { last_error: "robots.txt forbids https://birch-royal-institute.example/rss-0.xml", last_new_at: null });
addSource("Ashdown Polytechnic", "university", "KR", null, { last_error: "fetch failed", last_new_at: null });
addSource("Calder Privacy Office", "government", "GB", "Publishes a few times a year", { last_new_at: ago(74) });
addSource("Elmstead Space Agency", "government", "JP", null, { last_new_at: ago(95) });
addSource("Morrow Daily", "state_media", "CN", "State media. Use for plans and announcements", {});
addSource("Glenholt Translational Medicine", "journal", "US", null, { last_polled_at: null, last_new_at: null });
addSource("Farrow Assistive Technology Centre", "research_institute", "SG", null, {});

const techs = db.select().from(technologies).all();
const byName = (name: string) => {
  const found = techs.find((t) => t.name === name);
  if (!found) throw new Error(`No technology ${name}`);
  return found;
};
const added = db.insert(technologies).values({ name: "Robot guides for blind travellers", name_key: "robot guides for blind travellers",
  field: "robotics", stage: "early_use", origin: "scan", msf_link: "direct", first_seen_at: ago(3),
  description: "Wheeled or walking robots that lead a blind person through a public place." }).returning().get();
techs.push(added);

type Item = { tech: string; title: string; english?: string; source: string; stage?: string; isNew: string; use?: string; limit?: string;
  parts: [number, number, number]; days: number | null; summaryOnly?: boolean; via?: string };
const src = (name: string) => sources.find((s) => s.name === name)!;
let serial = 0;
function addPublication(item: Item, checked: boolean | null): number {
  const s = src(item.source);
  const tech = byName(item.tech);
  const points = s.type === "company_research" || s.type === "state_media" ? 5 : 10;
  const [advance, movement, reach] = item.parts;
  const base = { publisher_id: s.id, publisher_name: s.name, publisher_type: s.type, country: s.country, language: "en",
    technology_id: tech.id, field: tech.field };
  const url = `https://${s.name.toLowerCase().replace(/[^a-z]+/g, "-")}.example/news/${++serial}`;
  let via_id: number | null = null;
  if (item.via) {
    const v = src(item.via);
    via_id = db.insert(publications).values({ ...base, publisher_id: v.id, publisher_name: v.name, publisher_type: v.type,
      url: `https://${v.name.toLowerCase().replace(/[^a-z]+/g, "-")}.example/story/${serial}`, title: `News: ${item.title}`, title_key: `news ${serial}`,
      date_kind: "published", status: "not_emerging" }).returning().get().id;
  }
  return db.insert(publications).values({ ...base, url, via_id, title: item.title, title_key: item.title.toLowerCase(), title_english: item.english ?? null,
    published_at: item.days === null ? null : ago(item.days), date_kind: item.days === null ? "unknown" : "published",
    status: "sorted", stage: item.stage ?? tech.stage, advance, movement, reach, score: advance * 8 + movement * 6 + reach * 4 + points,
    finding: item.isNew, check_passed: checked, checked_at: checked ? ago(1) : null, read_from: item.summaryOnly ? "summary" : "full",
    whats_new: checked ? item.isNew : null, application: item.use ?? null, main_limit: item.limit ?? null }).returning().get().id;
}

const THIS_WEEK: Item[] = [
  { tech: "Physically assistive home robots", title: "Robot arm learns to help people dress from ten demonstrations", source: "Northfield University", stage: "prototype", parts: [4, 3, 4], days: 4,
    isNew: "A robot arm learned to pull a sleeve over a person's arm after watching ten demonstrations, where earlier systems needed hundreds.",
    use: "Help with dressing for people with limited arm movement, at home or in care homes.", limit: "Tested with 12 healthy adults who kept still. No trial yet with people who need care." },
  { tech: "Post-quantum cryptography", title: "National plan for moving public services to post-quantum encryption by 2032", source: "Harbour Cyber Agency", stage: "standard", parts: [3, 4, 4], days: 6, via: "Harbour Times",
    isNew: "The agency set dates for every public body: list affected systems by 2028, move the most important by 2030 and finish by 2032.",
    use: "Protecting records that must stay secret for decades.", limit: "Older equipment that cannot be updated has to be replaced, and the plan gives no budget." },
  { tech: "Silent speech and speech neuroprostheses", title: "Implant turns attempted speech into a voice in under a tenth of a second, in first home use by two people with paralysis after stroke: results of a nine-month study of accuracy, tiredness and daily conversation with family members", source: "Alder Bay Journal of Engineering", stage: "trial", parts: [5, 3, 2], days: 9, summaryOnly: true,
    isNew: "Two people used the implant at home for nine months and spoke with family at 62 words a minute.",
    use: "Giving back conversation to people who cannot speak after a stroke or motor neurone disease.", limit: "Two participants, and the implant needs brain surgery." },
  { tech: "Quantum networks", title: "市内40キロの光ファイバーで量子もつれを30日間維持することに成功", english: "Entanglement kept for 30 days across 40 km of city fibre", source: "Kestrel Research Council", stage: "prototype", parts: [4, 3, 2], days: 11,
    isNew: "A quantum link ran for 30 days without adjustment over ordinary city fibre, up from a few hours before.", limit: "The link carries a few hundred signals a second, too few for normal use." },
  { tech: "Contactless sensing by radio waves", title: "Ceiling sensor spots falls without a camera in 40 rental flats", source: "Linden Institute of Technology", stage: "trial", parts: [3, 4, 4], days: 2,
    isNew: "A radio sensor found 46 of 49 real falls over six months in the homes of older people living alone.",
    use: "Alerting family or care staff after a fall, without a camera or a wearable.", limit: "Two false alarms per flat each week, mostly caused by pets." },
  { tech: "Controls for AI agents", title: "Agent sandbox blocks tool misuse in company test", source: "Harbour Labs", stage: "prototype", parts: [3, 3, 3], days: 5,
    isNew: "A sandbox stopped 97% of attempts to make an AI agent misuse its tools, with 3% slower work.", use: "Running AI agents that handle forms or payments." },
  { tech: "Zero-knowledge proofs and verifiable credentials", title: "Wallet proves a person is under an income limit without showing the amount", source: "Rowan Research Council", stage: "trial", parts: [3, 4, 3], days: 12,
    isNew: "3,100 people used a phone wallet to prove they met an income limit, and the office saw only yes or no.",
    use: "Applying for help without handing over payslips.", limit: "Works only when the tax office issues the digital record." },
  { tech: "Robot guides for blind travellers", title: "City opens robot guide service at metro stations", source: "Morrow Daily", stage: "early_use", parts: [3, 4, 2], days: 3,
    isNew: "Robots now lead blind passengers from the entrance to the train at six stations.", use: "Travelling alone on public transport." },
  { tech: "In-memory and analog computing", title: "Analog chip runs a speech model on a hundredth of the power", source: "Quill Institute of Technology", stage: "lab", parts: [4, 1, 3], days: 16,
    isNew: "The chip ran a speech recognition model on 9 milliwatts with almost no loss of accuracy.", use: "Voice controls in small devices that run for months on a battery.", limit: "One chip in a lab, held at a fixed temperature." },
  { tech: "Social digital twins and agent-based policy simulation", title: "Simulated town of 10,000 AI residents predicts take-up of a childcare benefit", source: "Oakmere University", stage: "lab", parts: [3, 2, 3], days: null,
    isNew: "A simulated population predicted how many families would claim a benefit to within 4 points of the real figure.",
    use: "Testing a change of rules before it reaches families.", limit: "Checked against one past policy in one town." },
];

// One line each for the earlier weeks and the technology pages: technology | title | what is new | application | limit
const MORE = `
AI therapy chatbots|Chatbot with a human on call halves waiting time for counselling|A clinic's chatbot held first sessions and passed 1 in 9 people to a counsellor the same day.|First support for people waiting for counselling.|No comparison with a waiting list.
Post-quantum cryptography|Browser makers set a date to drop old encryption|Four browser makers will stop accepting older keys in 2030.|Every public website and app.|Sites on old servers would stop opening.
AI-run cyberattacks|AI agent breaks into 11 of 15 test networks without help|The agent finished in hours work that took specialists days.|Testing defences more often.|The test networks had known weaknesses.
Humanoid robots|Humanoid robot folds laundry for eight hours with two stops|The robot worked a full shift and needed a remote pilot twice.|Housework in care homes.|One room, one type of basket.
Soft exosuits and wearable robots|Powered trousers cut falls in stroke patients by a third|Ninety patients wore the suit for twelve weeks.|Walking practice at home.|The battery lasts 90 minutes.
Quantum computing|Error rate falls as quantum chip grows to 300 qubits|The largest test so far in which adding qubits lowered the error rate.|Chemistry and materials in the long term.|Far from the thousands of qubits needed.
AI sign language translation|Phone app signs back in three sign languages|The app answers in sign language with a drawn figure, with 81% understood by deaf testers.|Counters and hospitals without an interpreter.|Regional signs are often wrong.
Brain-computer interfaces|Headband lets people type by looking, without calibration|New users typed in the first minute, where earlier devices needed half an hour of setup.|Communication aids.|Half the speed of an eye tracker.
Digital phenotyping|Phone use patterns warn of relapse two weeks early|Changes in sleep and typing came before relapse in 7 of 10 cases.|Support for people leaving hospital.|61 participants from one clinic.
Voice cloning|Banks agree a shared test for cloned voices|Nine banks will test each call against the same set of cloned voices.|Protecting older customers from scams.|New cloning tools are missed until added.
Content provenance and AI watermarking|Camera standard adds tamper-proof origin labels|Labels now survive cropping and posting on social media.|Checking news pictures.|Labels can still be removed by a screenshot.
Federated learning|Hospitals in five countries train one model without sharing records|Accuracy matched a model trained on pooled records.|Joint work between agencies that may not share data.|Each site needs its own computing staff.
Quantum sensing|Quantum sensor finds buried pipes from a moving van|The sensor mapped 12 km of road in a day.|Road works and flood repair.|Fails near railway lines.
Neuromorphic and on-device AI|Hearing aid chip picks out one voice in a crowd|Wearers understood 30% more words in a noisy room.|Hearing aids and earphones.|Adds four hours of charging a week.
Phone networks from the sky|Ordinary phones reach emergency services through a satellite|Text messages arrived in under 20 seconds from open sea.|Disaster response.|No voice calls indoors.
Immersive worlds and child safety|Headset spots grooming patterns in virtual playgrounds|The tool flagged 8 of 10 staged cases within two minutes.|Child protection online.|Tested with actors, not children.
Causal machine learning for intervention choice|Model picks which families gain most from home visits|Visits assigned by the model kept 14% more children in school.|Choosing who gets limited places.|One region, and families could refuse.
Tactile and haptic communication devices|Tactile display lets blind readers feel moving graphics|A flat display raises 4,000 pins fast enough to show a moving chart.|School books and maps.|Costs as much as a small car.
AI companions|Toy companion forgets a child's secrets by design|The toy keeps nothing after the talk ends.|Play and language practice.|Parents cannot review what was said.
Homomorphic encryption|Encrypted search of a million records takes four seconds|Ten times faster than last year's best result.|Checking a list without revealing who is checked.|Needs special hardware.
Synthetic data for sensitive records|Statistics office releases its first artificial household survey|Researchers got the same answer as with real data in 17 of 20 studies.|Opening sensitive data to research.|Rare family types are missing.
Machine learning for early child development signs|Video check at age one agrees with specialists in four of five cases|Parents film five minutes of play at home.|Earlier referral to a specialist.|Too few children from minority groups.
Secure multi-party computation|Two agencies match lists without showing each other names|The match took 11 minutes for 2 million people.|Finding families missed by a benefit.|Both sides must run the same software.
Socially assistive robots|Care home robot remembers what residents like to talk about|Residents talked to it for twice as long in the second month.|Company for people living alone.|Staff spent 20 minutes a day on upkeep.
Quantum key distribution|Airport link protected by quantum keys for one year|No outage in twelve months of use.|Links between data centres.|Needs its own fibre.
Nerve-connected bionic limbs|Bionic hand gives back a sense of warmth|Users told warm from cold cups nine times in ten.|Everyday use of an artificial hand.|Three users.
AI persuasion and manipulation|Chatbots change minds more often when they know a person's age|Opinion moved 6 points more with personal details.|Rules for political and health advice.|Effect after one week is unknown.
Machine unlearning|Model forgets one person's data in minutes|A deletion request took 7 minutes, not a full retraining.|Meeting requests to be deleted.|Cannot be proven from outside.`
  .trim().split("\n").map((line) => line.split("|"));

const media = sources.filter((s) => ["university", "research_institute", "government", "journal", "media"].includes(s.type));
const pick = (i: number) => media[(i * 13 + 5) % media.length].name;
const week = (back: number) => weekStartFor(ago(back * 7), "Asia/Singapore");
const score = ({ source, parts: [a, m, r] }: Item) => a * 8 + m * 6 + r * 4 + (["company_research", "state_media"].includes(src(source).type) ? 5 : 10);
const ranked = (items: Item[]) => items.toSorted((a, b) => score(b) - score(a)); // the real scan lists by score too
ranked(THIS_WEEK).forEach((item, i) => db.insert(listEntries).values({ week_start: week(0), position: i + 1, publication_id: addPublication(item, true) }).run());
const sizes = [8, 7, 6, 5, 2];
let at = 0;
sizes.forEach((size, w) => {
  const items: Item[] = [];
  for (let p = 1; p <= size; p++) {
    const [tech, title, isNew, use, limit] = MORE[at++];
    items.push({ tech, title, source: pick(at), isNew, use, limit, parts: [p < 4 ? 4 : 3, 4 - (p % 3), 2 + (p % 3)], days: 7 * (w + 1) + p });
  }
  ranked(items).forEach((item, i) => db.insert(listEntries).values({ week_start: week(w + 1), position: i + 1, publication_id: addPublication(item, true) }).run());
});
// Sorted but never listed: a long history for two technologies, and a few for most others.
const ANGLES = ["Field study reports", "New method speeds up", "Ministry opens consultation on", "Team halves the cost of", "First long trial of", "Review finds gaps in"];
techs.forEach((tech, t) => {
  const count = tech.name === "Post-quantum cryptography" ? 46 : tech.name === "Humanoid robots" ? 23 : t % 9 === 8 ? 0 : 1 + (t % 5);
  for (let i = 0; i < count; i++) {
    addPublication({ tech: tech.name, title: `${ANGLES[(t + i) % ANGLES.length]} ${tech.name.replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase())}${i >= ANGLES.length ? `, part ${Math.floor(i / ANGLES.length) + 1}` : ""}`,
      source: pick(t * 7 + i), isNew: "Early results point to lower cost and wider use, with a larger test planned for next year.", parts: [2, 2 + (i % 2), 2 + (i % 3)], days: 3 + i * 2 }, null);
  }
});
db.insert(runs).values({ started_at: ago(0.25), finished_at: ago(0.2), status: "success", stats: { feeds_read: 136, feeds_failed: 7, new_publications: 84 } }).run();
closeDb(db);
console.log(`Ready: ${path} (${sources.length} sources, ${techs.length} technologies, ${serial} publications)`);
