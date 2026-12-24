# Seed data

Two files, copied verbatim into `backend/src/techscan/seed/`. Every source URL returned a parseable feed with
recent entries when checked on 2026-12-24 with the scanner's user agent. Sources that blocked the crawler or
had no feed (OECD OPSI, Code for America, MSF, NCSS and others) are not listed; the user adds sources later.

GDELT rejects keywords shorter than 3 characters, so queries spell out "artificial intelligence" instead of
"AI". Words in one query are ANDed; quoted words are phrases.

## sources.yaml

```yaml
# kind: rss for every entry. tier: 0 Singapore baseline, 2 government, 4 research, 5 ecosystem, 6 sector media.
- {name: "GDS blog (UK)", url: "https://gds.blog.gov.uk/feed/", kind: rss, country: GB, language: en, tier: 2, pillars: [A]}
- {name: "DWP Digital blog (UK)", url: "https://dwpdigital.blog.gov.uk/feed/", kind: rss, country: GB, language: en, tier: 2, pillars: [A, B]}
- {name: "DfE Digital blog (UK)", url: "https://dfedigital.blog.gov.uk/feed/", kind: rss, country: GB, language: en, tier: 2, pillars: [A, B]}
- {name: "UK Department for Education", url: "https://www.gov.uk/government/organisations/department-for-education.atom", kind: rss, country: GB, language: en, tier: 2, pillars: [A]}
- {name: "UK Department for Work and Pensions", url: "https://www.gov.uk/government/organisations/department-for-work-pensions.atom", kind: rss, country: GB, language: en, tier: 2, pillars: [A]}
- {name: "UK Department of Health and Social Care", url: "https://www.gov.uk/government/organisations/department-of-health-and-social-care.atom", kind: rss, country: GB, language: en, tier: 2, pillars: [A, B]}
- {name: "UK Incubator for AI", url: "https://www.gov.uk/government/organisations/incubator-for-artificial-intelligence.atom", kind: rss, country: GB, language: en, tier: 2, pillars: [B]}
- {name: "e-Estonia", url: "https://e-estonia.com/feed/", kind: rss, country: EE, language: en, tier: 2, pillars: [A, C]}
- {name: "Japan Digital Agency", url: "https://www.digital.go.jp/rss/news.xml", kind: rss, country: JP, language: ja, tier: 2, pillars: [A]}
- {name: "Korea Ministry of Health and Welfare", url: "https://www.mohw.go.kr/rss/board.es?mid=a10503000000&bid=0027", kind: rss, country: KR, language: ko, tier: 2, pillars: [A]}
- {name: "Taiwan Ministry of Health and Welfare", url: "https://www.mohw.gov.tw/rss-16-1.html", kind: rss, country: TW, language: zh, tier: 2, pillars: [A]}
- {name: "European Commission digital strategy", url: "https://digital-strategy.ec.europa.eu/en/rss.xml", kind: rss, country: EU, language: en, tier: 2, pillars: [A, C]}
- {name: "Foundations (What Works Centre for Children and Families)", url: "https://foundations.org.uk/feed/", kind: rss, country: GB, language: en, tier: 4, pillars: [A, B]}
- {name: "MDRC", url: "https://www.mdrc.org/rss.xml", kind: rss, country: US, language: en, tier: 4, pillars: [A]}
- {name: "Innovate UK", url: "https://www.gov.uk/government/organisations/innovate-uk.atom", kind: rss, country: GB, language: en, tier: 5, pillars: [C]}
- {name: "Innovate UK Business Connect", url: "https://iuk-business-connect.org.uk/feed/", kind: rss, country: GB, language: en, tier: 5, pillars: [C]}
- {name: "Stanford Social Innovation Review", url: "https://ssir.org/site/rss_2.0", kind: rss, country: US, language: en, tier: 5, pillars: [C]}
- {name: "ImpactAlpha", url: "https://impactalpha.com/feed/", kind: rss, country: INT, language: en, tier: 5, pillars: [C]}
- {name: "NextBillion", url: "https://nextbillion.net/feed/", kind: rss, country: INT, language: en, tier: 5, pillars: [C]}
- {name: "Fast Company social impact", url: "https://www.fastcompany.com/section/social-impact/rss", kind: rss, country: US, language: en, tier: 6, pillars: [A, C]}
- {name: "PublicTechnology", url: "https://www.publictechnology.net/feed/", kind: rss, country: GB, language: en, tier: 6, pillars: [A, B]}
- {name: "StateScoop", url: "https://statescoop.com/feed/", kind: rss, country: US, language: en, tier: 6, pillars: [A, B]}
- {name: "Route Fifty", url: "https://www.route-fifty.com/rss/all/", kind: rss, country: US, language: en, tier: 6, pillars: [A]}
- {name: "The Mandarin", url: "https://www.themandarin.com.au/feed/", kind: rss, country: AU, language: en, tier: 6, pillars: [A]}
- {name: "The Ageing Agenda", url: "https://theageingagenda.com.au/feed/", kind: rss, country: AU, language: en, tier: 6, pillars: [A, B]}
- {name: "GovTech Singapore media", url: "https://www.tech.gov.sg/media/rss.xml", kind: rss, country: SG, language: en, tier: 0, pillars: [A, B]}
- {name: "CNA Singapore", url: "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=10416", kind: rss, country: SG, language: en, tier: 0, pillars: [A]}
- {name: "The Straits Times Singapore", url: "https://www.straitstimes.com/news/singapore/rss.xml", kind: rss, country: SG, language: en, tier: 0, pillars: [A]}
```

## queries.yaml

```yaml
# engines: gdelt = news (last 7 days, 30 on first run); openalex = research (last 90 days).
- {text: '"proactive benefits" families', pillar: A, language: en, engines: [gdelt]}
- {text: '"automatic enrolment" "child benefit"', pillar: A, language: en, engines: [gdelt]}
- {text: '"family support" app government', pillar: A, language: en, engines: [gdelt]}
- {text: '"early childhood" "artificial intelligence"', pillar: A, language: en, engines: [gdelt, openalex]}
- {text: '"child protection" "predictive analytics"', pillar: A, language: en, engines: [gdelt, openalex]}
- {text: '"domestic violence" "safety app"', pillar: A, language: en, engines: [gdelt]}
- {text: 'caregivers "digital platform" government', pillar: A, language: en, engines: [gdelt]}
- {text: '"older adults" "remote monitoring" "social care"', pillar: A, language: en, engines: [gdelt, openalex]}
- {text: '"assistive technology" disability government programme', pillar: A, language: en, engines: [gdelt]}
- {text: 'youth "mental health" chatbot government', pillar: A, language: en, engines: [gdelt]}
- {text: '"financial assistance" eligibility automation government', pillar: A, language: en, engines: [gdelt]}
- {text: 'parenting app government pilot', pillar: A, language: en, engines: [gdelt]}
- {text: '育児 自治体 デジタル', pillar: A, language: ja, engines: [gdelt]}
- {text: '아동 복지 인공지능', pillar: A, language: ko, engines: [gdelt]}
- {text: '社会福利 人工智能 家庭', pillar: A, language: zh, engines: [gdelt]}
- {text: '"social workers" "artificial intelligence"', pillar: B, language: en, engines: [gdelt, openalex]}
- {text: '"case notes" "artificial intelligence" "social care"', pillar: B, language: en, engines: [gdelt, openalex]}
- {text: 'caseworkers "digital tool"', pillar: B, language: en, engines: [gdelt]}
- {text: '"social work" "decision support"', pillar: B, language: en, engines: [openalex]}
- {text: '"child welfare" "risk assessment" algorithm', pillar: B, language: en, engines: [gdelt, openalex]}
- {text: '"social care" workforce technology pilot', pillar: B, language: en, engines: [gdelt]}
- {text: '"social work" "virtual reality" training', pillar: B, language: en, engines: [gdelt, openalex]}
- {text: '"case management system" "social services"', pillar: B, language: en, engines: [gdelt]}
- {text: '"social impact bond"', pillar: C, language: en, engines: [gdelt, openalex]}
- {text: '"outcomes fund"', pillar: C, language: en, engines: [gdelt]}
- {text: '"challenge prize" care technology', pillar: C, language: en, engines: [gdelt]}
- {text: 'accelerator "care tech"', pillar: C, language: en, engines: [gdelt]}
- {text: '"impact investment" family technology', pillar: C, language: en, engines: [gdelt]}
- {text: '"regulatory sandbox" "social services"', pillar: C, language: en, engines: [gdelt]}
- {text: '"innovation fund" "social care"', pillar: C, language: en, engines: [gdelt]}
```
