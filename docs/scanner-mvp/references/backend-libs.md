# Backend library calls

Versions resolved on 2026-12-24 (Python 3.12): fastapi 0.168.4, starlette 1.11.2, uvicorn 0.58.0,
sqlalchemy 2.1.10, pydantic 2.14.4, pydantic-settings 2.16.4, httpx 0.29.0, feedparser 6.0.14,
trafilatura 2.4.0, pypdf 7.4.2, openai 3.76.1, fastembed 0.10.0, numpy 2.5.5, rapidfuzz 4.0.1,
argon2-cffi 25.1.0, typer 0.29.5, pyyaml 6.0.5, pytest 9.2.0, ruff 0.17.8, pyright 1.1.414.

Each call below was run against these versions.

## DeepSeek through the openai SDK

```python
from openai import OpenAI, APIError
client = OpenAI(api_key=api_key, base_url="https://api.deepseek.com", timeout=120.0, max_retries=2)
resp = client.chat.completions.create(
    model="deepseek-flash",                       # lists as "DeepSeek-V4.1-Flash" in GET /models
    messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
    temperature=0,
    response_format={"type": "json_object"},
    reasoning_effort="low",                       # accepted: low | high | max
    max_tokens=8000,
)
content = resp.choices[0].message.content        # str, e.g. '{"ok": true}'; may be None
resp.choices[0].finish_reason                    # "stop"; "length" when max_tokens was hit
resp.usage.prompt_tokens, resp.usage.completion_tokens   # ints; completion includes reasoning tokens
resp.model                                       # "deepseek-flash"
```

JSON mode needs the word "JSON" in the prompt; all three prompts contain it. Treat `content` that is `None`,
empty or not parseable by `json.loads` as an error. `openai.APIError` is the base class of every SDK error
(timeouts, 4xx, 5xx).

## httpx

```python
client = httpx.Client(headers={"User-Agent": ua}, timeout=30.0, follow_redirects=True)
resp = client.get(url, params=params, headers={"If-None-Match": etag, "If-Modified-Since": last_modified})
resp.status_code, resp.content, str(resp.url), resp.headers.get("content-type", ""), resp.headers.get("etag")
# tests: httpx.Client(transport=httpx.MockTransport(handler)) where handler(request: httpx.Request) -> httpx.Response
```

`httpx.HTTPError` is the base class of transport and timeout errors.

## robots.txt

```python
from urllib.robotparser import RobotFileParser
rp = RobotFileParser()
rp.parse(robots_text.splitlines())
rp.can_fetch(user_agent, url)   # bool
```

## feedparser

```python
f = feedparser.parse(content_bytes)
for e in f.entries:
    e.get("link"), e.get("title")
    e.get("published_parsed") or e.get("updated_parsed")   # time.struct_time in UTC, or None
# datetime(*st[:6]) gives a naive UTC datetime
```

RSS 2.0 and Atom both work; `f.entries` is `[]` for anything that is not a feed.

## trafilatura

```python
text = trafilatura.extract(html, url=url, include_comments=False, include_tables=True, favor_recall=True)  # str | None
meta = trafilatura.extract_metadata(html_str, default_url=url)   # Document, or None
meta.title   # str | None
meta.date    # "YYYY-MM-DD" | None
```

`extract_metadata` needs `str`; decode bytes with `html.decode("utf-8", errors="replace")`.

## pypdf

```python
reader = pypdf.PdfReader(io.BytesIO(data))
"\n\n".join((page.extract_text() or "") for page in reader.pages[:200]).strip()
```

A minimal one-page PDF for tests, verified to extract as `'Hello family support pilot'`:

```python
def minimal_pdf(text: str) -> bytes:
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = b"%PDF-1.4\n"
    offsets = []
    for i, body in enumerate(objs, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out
```

## fastembed

```python
from fastembed import TextEmbedding
model = TextEmbedding(model_name="sentence-transformers/paraphrase-multilingual-mpnet-base-v2", cache_dir=str(cache_dir))
vectors = list(model.embed(texts))     # list of np.ndarray, one per text, 768 floats; not normalised
```

The first use downloads about 1 GB into `cache_dir`. Tests never load it; they use `HashEmbedder`.

## rapidfuzz

```python
from rapidfuzz import fuzz
fuzz.partial_ratio(short, long)   # float 0..100: best match of `short` against any substring of `long`
```

## argon2-cffi

```python
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError, VerificationError
ph = PasswordHasher()
h = ph.hash(password)
ph.verify(h, password)   # True, or raises VerifyMismatchError (wrong password) / InvalidHashError
```

## GDELT DOC 2.0 API

```
GET https://api.gdeltproject.org/api/v2/doc/doc
    ?query=<query> sourcelang:<english|japanese|korean|chinese>
    &mode=artlist&format=json&maxrecords=50&timespan=7d&sort=datedesc
```

- Results: `{"articles": [{"url": "...", "url_mobile": "", "title": "...", "seendate": "20261224T053000Z",
  "socialimage": "...", "domain": "example.com", "language": "English", "sourcecountry": "United States"}]}`.
- No results: the body is `{}`.
- Too fast (more than one request per 5 s): HTTP 429, body text starting `Please limit requests to one every 5
  seconds`. The same text can also come with status 200.
- A keyword under 3 characters: status 200, body text `Your search contained a keyword that was too short.`
- Map language codes: `{"en": "english", "ja": "japanese", "ko": "korean", "zh": "chinese"}`.

## OpenAlex works API

```
GET https://api.openalex.org/works
    ?search=<query>&filter=from_publication_date:<YYYY-MM-DD>&per-page=25
    &select=id,doi,title,publication_date,language,primary_location,abstract_inverted_index
```

Response (trimmed, real):

```json
{"meta": {"count": 49906, "page": 1, "per_page": 2},
 "results": [{"id": "https://openalex.org/W7225814415",
              "doi": "https://doi.org/10.3262/978-3-6965-0083-2_014",
              "title": "Case note creation in social work using artificial intelligence – Findings from a mixed-method research project",
              "publication_date": "2026-11-11", "language": "en",
              "primary_location": {"landing_page_url": "https://doi.org/10.3262/978-3-6965-0083-2_014", "pdf_url": null},
              "abstract_inverted_index": {"This": [0], "study": [1, 128], "examines": [2]}}]}
```

- `abstract_inverted_index` maps each word to its positions; it can be `null`.
- Without an API key every request costs from a shared free budget of $0.10 a day per IP ($0.001 a request).
  Do not send an email address or `mailto` parameter.

## FastAPI test client

```python
from fastapi.testclient import TestClient
client = TestClient(app)                     # keeps cookies between requests
r = client.post("/api/auth/login", json={...}); r.status_code; r.json(); r.cookies.get("ts_session")
```

## typer

```python
app = typer.Typer(no_args_is_help=True)
@app.command("create-user")
def create_user_cmd(username: str, role: str = typer.Option(..., "--role"), password: str | None = typer.Option(None, "--password")): ...
typer.prompt("Password", hide_input=True, confirmation_prompt=True)
# tests: from typer.testing import CliRunner; CliRunner().invoke(app, ["init-db"], env={...}); result.exit_code, result.output
```
