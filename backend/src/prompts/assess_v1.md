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
