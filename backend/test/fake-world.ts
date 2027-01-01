import { fileURLToPath } from "node:url";
import { FakeLLM } from "../src/llm.ts";
import { ymd } from "../src/util.ts";
import { fakeFetch } from "./helpers.ts";

/** A small made-up web and model for the pipeline tests and the demo database. Nothing here touches the network. */
export const WORLD_REGISTER = {
  publishers: fileURLToPath(new URL("./fixtures/publishers.yaml", import.meta.url)),
  technologies: fileURLToPath(new URL("./fixtures/technologies.yaml", import.meta.url)),
};

type Item = {
  feed: string; // the address of the feed or page that lists it
  url: string;
  title: string;
  /** Days before the world's base date. */
  days: number;
  body: string;
  link?: { text: string; url: string };
  sort: Record<string, unknown> | null; // null: not emerging
  check?: Record<string, unknown>;
  blocked?: boolean; // its page answers 403
};

const NORTHFIELD = "https://news.northfield.example/rss.xml";
const QUANTUM = "https://quantum.example/news";
const HARBOUR = "https://harbour.example/rss.xml";
const ORCHID = "https://orchid.example/rss.xml";
const STATE_DAILY = "https://statedaily.example/rss.xml";
const PUBMED = "pubmed:JP";

/** The sort reply for an emerging item. */
function emerging(
  field: string,
  technology: { watch?: string; new_technology?: string },
  [advance, stage_move, reach]: [number, number, number],
  what: string,
): Record<string, unknown> {
  return { emerging: true, field, watch: null, new_technology: null, ...technology, advance, stage_move, reach, stage: "trial", what };
}

/** The check reply for an item that passes; each claim uses a sentence of the body as its quote. */
function passes(
  technology: { technology?: string; new_technology?: string },
  stage: string,
  stage_quote: string,
  [whats_new, whats_new_quote]: [string, string],
  [application, application_quote]: [string, string],
  [limit, limit_quote]: [string, string] | [null, null] = [null, null],
): Record<string, unknown> {
  return {
    same_publication: true, emerging: true, reason: "", title_english: null, technology: null, new_technology: null, ...technology,
    stage, stage_quote, whats_new, whats_new_quote, application, application_quote, limit, limit_quote,
  }; // prettier-ignore
}

const ITEMS: Item[] = [
  {
    feed: NORTHFIELD,
    url: "https://news.northfield.example/ring",
    title: "Battery-free ring reads heart rhythm in a six-week home trial",
    days: 10,
    body: "Forty volunteers wore the ring at home for six weeks. The ring takes its power from a nearby phone and has no battery. It could let clinics watch patients between visits. The ring missed one in ten irregular beats when the wearer was moving.",
    sort: emerging("sensing", { watch: "Battery-free sensors" }, [3, 4, 3], "A ring with no battery reads heart rhythm at home."),
    check: passes({ technology: "Battery-free sensors" }, "trial", "Forty volunteers wore the ring at home for six weeks",
      ["A ring with no battery recorded heart rhythm for six weeks.", "The ring takes its power from a nearby phone and has no battery"],
      ["Clinics could watch patients between visits.", "It could let clinics watch patients between visits"],
      ["It missed one in ten irregular beats during movement.", "The ring missed one in ten irregular beats when the wearer was moving"]),
  },
  {
    feed: QUANTUM,
    url: "https://quantum.example/news/101",
    title: "Quantum link holds for 30 days across 40 km of city fibre",
    days: 9,
    body: "The team kept a quantum link running for 30 days over 40 km of ordinary city fibre. Two laboratories took part in the experiment. Such links could protect data sent between hospitals or banks. The link still needs cooled detectors at both ends.",
    sort: emerging("quantum", { watch: "Quantum networks" }, [4, 3, 3], "A quantum link ran for 30 days over city fibre."),
    check: passes({ technology: "Quantum networks" }, "prototype", "Two laboratories took part in the experiment",
      ["A quantum link ran for 30 days over ordinary city fibre.", "The team kept a quantum link running for 30 days over 40 km of ordinary city fibre"],
      ["It could protect data sent between hospitals or banks.", "Such links could protect data sent between hospitals or banks"],
      ["It needs cooled detectors at both ends.", "The link still needs cooled detectors at both ends"]),
  },
  {
    feed: NORTHFIELD,
    url: "https://news.northfield.example/dressing",
    title: "Robot arm learns to help people dress from ten demonstrations",
    days: 3,
    body: "The arm learned to pull on a sleeve after watching a carer ten times. Twelve residents of a care home tried it over a month. The same method could teach robots other personal care tasks. The arm stops when the person moves suddenly, so each attempt took four minutes.",
    sort: emerging("robotics", { watch: "Assistive robots" }, [4, 3, 3], "A robot arm learned to help with dressing from ten demonstrations."),
    check: passes({ technology: "Assistive robots" }, "trial", "Twelve residents of a care home tried it over a month",
      ["A robot arm learned to help with dressing from ten demonstrations.", "The arm learned to pull on a sleeve after watching a carer ten times"],
      ["Robots could learn other personal care tasks the same way.", "The same method could teach robots other personal care tasks"],
      ["Each attempt took four minutes.", "so each attempt took four minutes"]),
  },
  {
    feed: HARBOUR,
    url: "https://harbour.example/banks-encryption",
    title: "Banks told to replace encryption before quantum computers arrive",
    days: 2,
    body: "Banks must list the encryption they use by next year, under a plan published on Monday by the national cyber agency. The plan asks critical services to finish the move within eight years. Experts said the dates are tight.",
    link: { text: "a plan published on Monday", url: "https://agency.example/plans/encryption" },
    sort: emerging("security and privacy", { watch: "Post-quantum cryptography" }, [2, 4, 5], "A national plan sets dates for moving to post-quantum encryption."),
  },
  {
    feed: ORCHID,
    url: "https://orchid.example/sandbox",
    title: "Agent sandbox blocks tool misuse in company test",
    days: 2,
    body: "The sandbox checks every tool call an AI agent makes against a written policy. In our own test it blocked 96 of 100 attempts at misuse. Teams could use it to let agents work on real systems with less risk. It adds about half a second to each call.",
    sort: emerging("AI systems", { watch: "Controls for AI agents" }, [3, 2, 4], "A sandbox checks each tool call an agent makes."),
    check: passes({ technology: "Controls for AI agents" }, "prototype", "In our own test it blocked 96 of 100 attempts at misuse",
      ["A sandbox checks every tool call an AI agent makes against a policy.", "The sandbox checks every tool call an AI agent makes against a written policy"],
      ["Teams could let agents work on real systems with less risk.", "Teams could use it to let agents work on real systems with less risk"],
      ["It adds about half a second to each call.", "It adds about half a second to each call"]),
  },
  {
    feed: STATE_DAILY,
    url: "https://statedaily.example/robot-guide",
    title: "City opens robot guide service at metro stations",
    days: 1,
    body: "Blind passengers can now book a robot guide at six metro stations. The robot leads the passenger to the platform and warns of obstacles on the way. The city plans to extend the service to every station next year.",
    sort: emerging("robotics", { new_technology: "Robot guide for blind travellers" }, [2, 4, 2], "Robots guide blind passengers in six stations."),
    check: passes({ new_technology: "Robot guides for blind travellers" }, "early use", "Blind passengers can now book a robot guide at six metro stations",
      ["Blind passengers can book a robot guide at six stations.", "Blind passengers can now book a robot guide at six metro stations"],
      ["It leads the passenger to the platform and warns of obstacles.", "The robot leads the passenger to the platform and warns of obstacles on the way"]),
  },
  {
    feed: NORTHFIELD,
    url: "https://news.northfield.example/memory",
    title: "Quantum memory stores light for one hour",
    days: 2,
    body: "The memory held a pulse of light in a crystal for one hour, far longer than earlier devices in the same laboratory. The work is at an early stage. Long storage times matter for links over long distances, the team said.",
    sort: emerging("quantum", { watch: "Quantum networks" }, [4, 1, 3], "A crystal stored light for one hour."),
    // Its quotes are not in the body, so this pick fails the check.
    check: passes({ technology: "Quantum networks" }, "lab", "Ten hospitals have installed the memory in their basements",
      ["The memory works at room temperature.", "Engineers confirmed stable operation at room temperature without cooling"],
      ["It could serve long links.", "Long storage times matter for links over long distances"]),
  },
  {
    feed: PUBMED,
    url: "https://doi.org/10.1000/tactile",
    title: "Tactile display lets blind readers feel moving graphics",
    days: 4,
    blocked: true,
    body: "Blind readers have little access to moving graphics. We built a display whose 4,000 pins rise and fall thirty times a second. Nine blind readers could follow simple animations with their fingers. The display could support lessons in science and maps. It is heavy and costs as much as a small car.",
    sort: emerging("human-machine interfaces", { new_technology: "Refreshable tactile displays" }, [3, 2, 2], "A pin display shows moving graphics by touch."),
    check: passes({ new_technology: "Refreshable tactile displays" }, "prototype", "We built a display whose 4,000 pins rise and fall thirty times a second",
      ["A display of 4,000 pins shows moving graphics by touch.", "We built a display whose 4,000 pins rise and fall thirty times a second"],
      ["It could support lessons in science and maps.", "The display could support lessons in science and maps"],
      ["It is heavy and expensive.", "It is heavy and costs as much as a small car"]),
  },
  {
    feed: NORTHFIELD,
    url: "https://news.northfield.example/sports-hall",
    title: "University opens a new sports hall for students and staff",
    days: 1,
    body: "The hall has two courts and a climbing wall. It opens to students and staff on Monday, and local schools can book it at weekends. The building took two years to complete and replaces the old gym.",
    sort: null,
  },
];

/** The official plan the Harbour Times story reports. No feed lists it. */
const PLAN = {
  url: "https://agency.example/plans/encryption",
  title: "National plan for moving to post-quantum encryption",
  body: "Critical services must finish the move to post-quantum encryption within eight years. Each organisation lists the encryption it uses by the end of next year. The plan applies to banks, hospitals and energy firms. Older devices that cannot be updated must be replaced.",
  check: passes({ technology: "Post-quantum cryptography" }, "standard or rule", "The plan applies to banks, hospitals and energy firms",
    ["Critical services must move to post-quantum encryption within eight years.", "Critical services must finish the move to post-quantum encryption within eight years"],
    ["It covers banks, hospitals and energy firms.", "The plan applies to banks, hospitals and energy firms"],
    ["Older devices that cannot be updated must be replaced.", "Older devices that cannot be updated must be replaced"]),
};

const LABELS: Record<string, { description: string; msf_link: string }> = {
  "Robot guides for blind travellers": { description: "Robots that lead blind people through public places.", msf_link: "direct" },
  "Refreshable tactile displays": { description: "Surfaces that raise and lower pins to show graphics by touch.", msf_link: "direct" },
};

export type FakeWorld = { fetch: ReturnType<typeof fakeFetch>; llm: FakeLLM; now: Date };

/** Feeds show only items published by `world.now`, which starts at `base`; move it to run the scan on another day. */
export function fakeWorld(base: Date): FakeWorld {
  const dated = ITEMS.map((item) => ({ ...item, date: new Date(base.getTime() - item.days * 86_400_000) }));
  const listed = (feed: string) => dated.filter((item) => item.feed === feed && item.date <= world.now);
  const html = (body: string, type = "text/html") => new Response(body, { headers: { "Content-Type": type } });

  function article(title: string, body: string, date: Date | null, link?: { text: string; url: string }): string {
    const linked = link ? body.replace(link.text, `<a href="${link.url}">${link.text}</a>`) : body;
    const meta = date ? `<meta property="article:published_time" content="${ymd(date)}">` : "";
    return `<html><head><title>${title}</title>${meta}</head><body><article><h1>${title}</h1><p>${linked}</p></article></body></html>`;
  }

  function respond(req: Request): Response {
    const url = new URL(req.url);
    const address = url.origin + url.pathname;
    if (url.pathname === "/robots.txt") return new Response("none", { status: 404 });
    if (url.hostname === "eutils.ncbi.nlm.nih.gov") {
      const papers = listed(PUBMED);
      if (url.pathname.endsWith("esearch.fcgi")) {
        return html(JSON.stringify({ esearchresult: { idlist: papers.map((_, i) => String(i + 1)) } }), "application/json");
      }
      return html(`<?xml version="1.0"?><PubmedArticleSet>${papers.map(paperXml).join("")}</PubmedArticleSet>`, "text/xml");
    }
    if (address === QUANTUM) {
      const links = listed(QUANTUM).map((item) => `<li><a href="${item.url}"><h3>${item.title}</h3></a><span>${ymd(item.date)}</span></li>`);
      return html(`<html><body><ul>${links.join("")}</ul></body></html>`);
    }
    if ([NORTHFIELD, HARBOUR, ORCHID, STATE_DAILY].includes(address)) {
      const items = listed(address).map(
        (item) =>
          `<item><title>${item.title}</title><link>${item.url}</link><pubDate>${item.date.toUTCString()}</pubDate><description>${item.body}</description></item>`,
      );
      return html(`<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${items.join("")}</channel></rss>`, "application/rss+xml");
    }
    if (address === PLAN.url) return html(article(PLAN.title, PLAN.body, new Date(base.getTime() - 3 * 86_400_000)));
    const item = dated.find((one) => one.url === address);
    if (!item || item.blocked) return new Response("refused", { status: 403 });
    return html(article(item.title, item.body, item.date, item.link));
  }

  function paperXml(item: Item & { date: Date }): string {
    const [year, month, day] = ymd(item.date).split("-");
    return (
      `<PubmedArticle><MedlineCitation><Article><Journal><Title>Science robotics</Title></Journal><ArticleTitle>${item.title}.</ArticleTitle>` +
      `<Abstract><AbstractText>${item.body}</AbstractText></Abstract>` +
      `<AuthorList><Author><AffiliationInfo><Affiliation>Example University, Kyoto, Japan.</Affiliation></AffiliationInfo></Author></AuthorList>` +
      `<ArticleDate><Year>${year}</Year><Month>${month}</Month><Day>${day}</Day></ArticleDate></Article></MedlineCitation>` +
      `<PubmedData><ArticleIdList><ArticleId IdType="doi">${item.url.replace("https://doi.org/", "")}</ArticleId></ArticleIdList></PubmedData></PubmedArticle>`
    );
  }

  /** Answers each prompt in src/prompts by its first words. */
  function reply(system: string, user: string): Record<string, unknown> {
    if (system.startsWith("You sort news")) {
      const batch = JSON.parse(user) as { id: number; title: string }[];
      return {
        items: batch.map(({ id, title }) => {
          const sort = ITEMS.find((item) => item.title === title)?.sort;
          return sort ? { id, ...sort } : { id, emerging: false };
        }),
      };
    }
    if (system.startsWith("A news story may report")) {
      const { links } = JSON.parse(user) as { links: { n: number; url: string }[] };
      const link = links.find((one) => one.url === PLAN.url);
      return link
        ? { link: link.n, publisher: "Cyber Agency", publisher_type: "government" }
        : { link: null, publisher: null, publisher_type: null };
    }
    if (system.startsWith("You check one publication")) {
      const { title } = JSON.parse(user.split("\n\n")[0]) as { title: string };
      const check = title === PLAN.title ? PLAN.check : ITEMS.find((item) => item.title === title)?.check;
      if (!check) throw new Error(`No check reply for ${title}`);
      return check;
    }
    if (system.startsWith("You describe emerging technologies")) {
      const batch = JSON.parse(user) as { id: number; name: string }[];
      return { technologies: batch.map(({ id, name }) => ({ id, ...LABELS[name] })) };
    }
    throw new Error("Unknown prompt");
  }

  const world: FakeWorld = { fetch: fakeFetch(respond), llm: new FakeLLM(Array(500).fill(reply)), now: base };
  return world;
}
