# Tech Scan MVP plan

- Plan: `scanner-mvp`
- Base branch: `main`
- Feature branch: `feature/scanner-mvp`
- Worker model: `opencode-go/deepseek-v4.1-flash`
- Max parallel: `3`

## Goal

A first working version of the scanner described in `docs/design.md`, running on the user's own machine:

- `techscan run` (or the built-in daily schedule) collects pages from 28 seed feeds and 30 search queries.
  DeepSeek extracts quote-backed facts from each page, the facts are grouped into initiatives, and each
  initiative gets scores and a suggested label. A weekly review queue of about 35 items is built.
- `techscan serve` serves an SGDS-styled dashboard. The user signs in and sees the Overview. They label the
  week's queue from the keyboard in Review, search and filter every initiative in Library, and open an
  Initiative page with its evidence quotes, snapshot links, scores and timeline.
- Team members sign in as viewers and can read everything but not label.
- Every label is stored with the suggestion it agreed or disagreed with, ready for the learning loops in
  later plans.

## Value

- Users: the user reviews a ranked list of about 35 items a week instead of searching sites by hand. Most
  items take one key press. Every claim links to its source quote, so trusting an item takes seconds.
- Business: MSF gets a repeatable, documented way to spot technology worth trialling, across all three
  pillars and beyond English sources. It runs on free data and costs only DeepSeek tokens.
- Operations: one process and one data folder (`~/.local/share/techscan`); nothing to install beyond `uv`
  and Node. A missed day catches up by itself.
- Maintainers: typed contracts (`interfaces.md`) and an offline test suite with fake LLM, fetcher and
  embedder. Later plans (review loop, self-improvement) build on stored labels, prompt versions and LLM call
  records.

Added complexity:

| Item | Who benefits | What changes for them | Without it |
|---|---|---|---|
| Python package `techscan` (FastAPI, SQLAlchemy, httpx, trafilatura, feedparser, pypdf) | the user | the whole scan runs from one command and one server | no scanner |
| SQLite database file in WAL mode | the user | no database server to install; backup is copying one folder | needs Docker or system PostgreSQL, which this machine lacks |
| DeepSeek adapter (`llm.py`) with `FakeLLM` | the user; maintainers | extraction, merge and scoring use one client with tokens recorded; tests run offline | LLM calls scattered across modules; no cost records; tests would need the network |
| fastembed with a 1 GB multilingual model | the user | articles about the same programme merge into one initiative; items already in Singapore are marked | the queue fills with duplicates and with things Singapore already runs |
| rapidfuzz quote check | the user | invented details are removed before they reach the dashboard | the user cannot trust any extracted field without opening the source |
| Scheduler thread in `techscan serve` | the user | scans happen daily without cron, and catch up after the machine was off | the user must remember to run the scan |
| Local accounts with argon2 passwords and session cookies | the user and their team | the team can read on the network while only the user labels | anyone who can reach the port could read and change labels |
| React dashboard with SGDS web components, React Router and TanStack Query (Node toolchain) | the user and their team | a professional, government-styled UI with shareable URLs and cached data | no dashboard, which the user asked for |
| typer CLI `techscan` | the user | setup, users, runs and serving are single commands | manual Python snippets for every task |

## Scope

In scope:
- Backend package, database, seed sources and queries, discovery (RSS, GDELT, OpenAlex), fetching with
  robots.txt and snapshots, prescreen, DeepSeek extraction with quote check, entity resolution, scoring,
  suggested labels, weekly queue, pipeline, scheduler, CLI.
- API: auth, overview, initiatives list and detail, snapshots, review queue, label and undo.
- Dashboard: login, app shell, Overview, Review (desktop, keyboard), Library, Initiative detail.

Out of scope:
- Roadmap phase 2 and later: few-shot memory, active learning beyond the fixed queue mix, mobile review cards,
  Shortlist board, Digest, System section, source and query yield, bandits, proposals, classifiers,
  taxonomy evolution, gold-set tooling, Insights.
- Editing initiative fields, merging duplicates by hand, labelling from the Initiative page, comments.
- Pages that need a headless browser (Playwright), Google News RSS (its links need decoding), paid sources,
  email, SSO, dark theme, database migrations tooling (Alembic).

## Constraints and assumptions

- Personal tool on the user's machine. SQLite only; the code goes through SQLAlchemy so PostgreSQL stays a
  later configuration change plus a migration.
- DeepSeek model id is `deepseek-flash` (listed as DeepSeek-V4.1-Flash), called through the `openai` SDK at
  `https://api.deepseek.com` with `reasoning_effort="low"`. Only public web text is sent.
- Embeddings: `sentence-transformers/paraphrase-multilingual-mpnet-base-v2` through fastembed (ONNX, CPU,
  768 dimensions), standing in for BGE-M3, which fastembed does not ship.
- Pre-screen is rules only; the embedding pre-screen and classifier wait for labels (phase 3).
- 28 seed sources (all checked live) instead of the design's 60–100: most other candidates block crawlers or
  have no feed. The user adds sources by editing `seed/sources.yaml` and running `techscan seed`.
- The crawler identifies itself honestly (`TechScan/0.1 (personal research crawler)`) and obeys robots.txt.
- Merge thresholds (0.92 auto, 0.80 ask), the SG-twin threshold (0.80), score weights and the queue mix
  (60/25/15) are starting values, checked in the live gate and tuned in later plans.
- Dashboard form controls are native HTML styled with SGDS tokens; SGDS components are used for navigation,
  buttons, badges, alerts, cards, progress and spinners. The official government masthead is left out.
- Desktop first. Pages are responsive, but the mobile-specific review cards are phase 2.

## Shared context

- Stack:
  - Backend: Python 3.12, uv, fastapi 0.168, starlette 1.11, uvicorn 0.58, sqlalchemy 2.1, pydantic 2.14,
    pydantic-settings 2.16, httpx 0.29, feedparser 6.0, trafilatura 2.4, pypdf 7.4, openai 3.76,
    fastembed 0.10, numpy 2.5, rapidfuzz 4.0, argon2-cffi 25.1, typer 0.29, pyyaml 6.0; pytest 9.2,
    ruff 0.17, pyright 1.1.414.
  - Frontend: Node 26, npm, React 19.3, react-router-dom 7.18, @tanstack/react-query 5.108,
    @govtechsg/sgds-web-component 3.34.0, Vite 8.4, TypeScript 7.1, Vitest 5.1, jsdom 31,
    @testing-library/react 16.3, @testing-library/user-event 14.6, @testing-library/jest-dom 8.0, oxlint 1.99.
- Install: `cd backend && uv sync` and `cd frontend && npm ci`
- Build: `cd frontend && npm run build` (backend: none)
- Typecheck: `cd backend && uv run pyright` and `cd frontend && npm run typecheck`
- Lint: `cd backend && uv run ruff check . && uv run ruff format --check .` and `cd frontend && npm run lint`
- Test, whole suite: `cd backend && uv run pytest` and `cd frontend && npm test`
- Test, one file: `cd backend && uv run pytest tests/<file>.py` and `cd frontend && npx vitest run src/test/<file>`
- Expected outputs: pytest prints `<n> passed in <t>s`; vitest prints `Tests  <n> passed (<n>)`;
  pyright prints `0 errors, 0 warnings, 0 informations`; ruff prints `All checks passed!` and
  `<n> files already formatted`; `tsc` and `oxlint` print nothing and exit 0.
- Conventions:
  - Python modules live under `backend/src/techscan/`, tests under `backend/tests/` named `test_<module>.py`.
    Plain functions and dataclasses; classes only where `interfaces.md` defines one.
  - Contracts are in `docs/scanner-mvp/interfaces.md`. Import types from the module that defines them;
    never redefine a type another module owns.
  - All datetimes are naive UTC from `techscan.db.utcnow()`. Functions that need the time take `now` as a
    parameter, so tests pass fixed times.
  - Tests never touch the network or the real DeepSeek key. HTTP goes through
    `httpx.Client(transport=httpx.MockTransport(handler))`, LLM calls through `techscan.llm.FakeLLM`,
    embeddings through `techscan.embed.HashEmbedder`. Database tests use the `session` fixture from
    `backend/tests/conftest.py` (in-memory SQLite).
  - Frontend: function components, named exports except pages (default export). Tests live in
    `frontend/src/test/`, mock the API with `mockApi` and render with `renderWithProviders` from
    `frontend/src/test/utils.tsx`. Use visible text and roles in queries, not CSS classes.
  - Each page has its own stylesheet `src/pages/<Page>.css` with class names prefixed by the page
    (`.review-…`); shared classes (`.ts-…`) live in `src/styles.css`. Colours, fonts and spacing come from
    SGDS tokens (`var(--sgds-…)`), never hard-coded hex values.
  - User-visible text is plain English, sentence case, and verbatim from the task where given.
- Gotchas:
  - `DEEPSEEK_API_KEY` is set in this machine's environment. Tests that check defaults must
    `monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)`, and no test may call DeepSeek.
  - Do not import `@govtechsg/sgds-web-component/css/sgds.css` or `css/utility.css`; they need Tailwind and
    break `vite build`.
  - SGDS components render into shadow DOM; Testing Library sees only the light-DOM children you pass in.
  - GDELT rejects keywords under 3 characters and rate-limits to one request per 5 s per IP.
  - The repository has no commits before this plan; `main` holds only `docs/`.
- Supporting docs:
  - [design.md](design.md): components, pipeline order, status flow, scoring, queue and review-screen rules.
    Read the section your task names.
  - [interfaces.md](interfaces.md): every shared signature, model, API shape and CLI command.
  - [prompts.md](prompts.md): the three prompt files and the user-message formats.
  - [seed-data.md](seed-data.md): `sources.yaml` and `queries.yaml`, verbatim.
  - [references/backend-libs.md](references/backend-libs.md): exact library calls, GDELT and OpenAlex
    request and response shapes, the PDF test helper.
  - [references/sgds.md](references/sgds.md): SGDS imports, components, props, tokens, testing notes.

## Task overview

| Task | Title | Depends on | Wave | Executor |
|---|---|---|---|---|
| T1 | Scaffold the backend package with settings and engine | - | 1 | worker |
| T2 | Add the taxonomy and ORM models | T1 | 2 | worker |
| T3 | Add the embedder, the DeepSeek client and the prompts | T1 | 2 | worker |
| T4 | Add the polite HTTP fetcher and text extraction | T1 | 2 | worker |
| T5 | Fetch pending documents and store snapshots | T2, T4 | 3 | worker |
| T6 | Discover documents from feeds, GDELT and OpenAlex | T2, T4 | 3 | worker |
| T7 | Add seed sources, queries and the seed loader | T2 | 3 | worker |
| T8 | Add the evidence schema, quote check and prescreen | T2 | 3 | worker |
| T9 | Extract evidence from fetched documents with DeepSeek | T3, T8 | 4 | worker |
| T10 | Resolve evidence into initiatives | T3, T8 | 4 | worker |
| T11 | Score initiatives and suggest labels | T3, T2 | 3 | worker |
| T12 | Build the weekly review queue | T2 | 3 | worker |
| T13 | Add local accounts, passwords and sessions | T2 | 3 | worker |
| T14 | Add the API app, auth routes and static serving | T13, T24 | 4 | worker |
| T24 | Add the API response schemas | T2 | 3 | worker |
| T15 | Add the read API: overview, initiatives, meta and snapshots | T14, T12, T24 | 5 | worker |
| T16 | Add the review API: queue, label and undo | T14, T12, T24 | 5 | worker |
| T17 | Wire the pipeline run | T5, T6, T9, T10, T11, T12, T14, T16 | 6 | worker |
| T25 | Add the scheduler and the techscan CLI | T17, T7, T13, T14 | 7 | worker |
| T18 | Scaffold the dashboard with Vite, React and SGDS | - | 1 | worker |
| T19 | Add the API client, auth provider and test utilities | T18 | 2 | worker |
| T26 | Add sign-in, routing and the app shell | T19 | 3 | worker |
| T20 | Build the Overview page | T26 | 4 | worker |
| T21 | Build the keyboard-driven Review page | T26 | 4 | worker |
| T22 | Build the Library page | T26 | 4 | worker |
| T23 | Build the Initiative detail page | T26 | 4 | worker |

## Tasks

### T1: Scaffold the backend package with settings and engine
- depends_on: []
- executor: worker
- files: `backend/pyproject.toml` (new), `backend/uv.lock` (new), `backend/src/techscan/__init__.py` (new), `backend/src/techscan/config.py` (new), `backend/src/techscan/db.py` (new), `backend/tests/test_config_db.py` (new), `.gitignore` (new)
- read_first: `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#database`
- context:
  - `backend/pyproject.toml`, verbatim:
    ```toml
    [project]
    name = "techscan"
    version = "0.1.0"
    description = "Horizon scanner for social and family technology"
    requires-python = ">=3.12"
    dependencies = [
        "argon2-cffi>=25.1.0",
        "fastapi>=0.168.4",
        "fastembed>=0.10.0",
        "feedparser>=6.0.14",
        "httpx>=0.29.0",
        "numpy>=2.5.5",
        "openai>=3.76.1",
        "pydantic>=2.14.4",
        "pydantic-settings>=2.16.4",
        "pypdf>=7.4.2",
        "pyyaml>=6.0.5",
        "rapidfuzz>=4.0.1",
        "sqlalchemy>=2.1.10",
        "trafilatura>=2.4.0",
        "typer>=0.29.5",
        "uvicorn[standard]>=0.58.0",
    ]

    [project.scripts]
    techscan = "techscan.cli:app"

    [dependency-groups]
    dev = ["pyright>=1.1.414", "pytest>=9.2.0", "ruff>=0.17.8"]

    [build-system]
    requires = ["hatchling"]
    build-backend = "hatchling.build"

    [tool.hatch.build.targets.wheel]
    packages = ["src/techscan"]

    [tool.pytest.ini_options]
    testpaths = ["tests"]
    addopts = "-q"

    [tool.ruff]
    line-length = 120
    target-version = "py312"

    [tool.ruff.lint]
    select = ["E", "F", "I", "B", "UP"]

    [tool.pyright]
    include = ["src", "tests"]
    typeCheckingMode = "basic"
    pythonVersion = "3.12"
    venvPath = "."
    venv = ".venv"
    ```
  - `.gitignore` at the repo root, verbatim:
    ```
    .venv/
    __pycache__/
    *.pyc
    .pytest_cache/
    .ruff_cache/
    .env
    data/
    node_modules/
    frontend/dist/
    ```
  - `config.py` is given in full in `interfaces.md#settings`; copy it.
  - `db.py` signatures and SQLite rules are in `interfaces.md#database`. `init_db` loads the models with
    `importlib.import_module("techscan.models")` inside the function body (a dynamic import, so pyright does
    not need `models.py`, which arrives in T2), then calls `Base.metadata.create_all(engine)`. T1 tests do not
    call `init_db`.
  - `techscan.cli` does not exist yet; the `[project.scripts]` entry is for T17.
- steps:
  1. Create `backend/pyproject.toml` and `.gitignore` as above.
  2. Create `backend/src/techscan/__init__.py` containing only `"""Tech Scan: horizon scanner for social and family technology."""`.
  3. Create `backend/src/techscan/config.py` from `interfaces.md#settings`.
  4. Create `backend/src/techscan/db.py` with `Base`, `utcnow`, `make_engine`, `make_session_factory`, `init_db`. Register the PRAGMAs with `sqlalchemy.event.listens_for(engine, "connect")`; run `journal_mode=WAL` only when the URL is not `:memory:`. For a file URL, create the parent directory with `Path(...).parent.mkdir(parents=True, exist_ok=True)` (use `engine.url.database`).
  5. Run `cd backend && uv sync` to create `backend/uv.lock` and `.venv`.
  6. Write `backend/tests/test_config_db.py` with the test cases below.
- test_cases:
  - "test_settings_defaults": with `DEEPSEEK_API_KEY` and every `TECHSCAN_*` variable removed (monkeypatch), `Settings(_env_file=None)` has `deepseek_model == "deepseek-flash"`, `deepseek_api_key == ""`, `queue_size == 35`, `timezone == "Asia/Singapore"`, and `db_url` ends with `/.local/share/techscan/techscan.db`.
  - "test_settings_env_override": with `TECHSCAN_DATA_DIR=<tmp_path>` and `DEEPSEEK_API_KEY=abc` set, `Settings(_env_file=None)` has `data_dir == tmp_path`, `deepseek_api_key == "abc"`, `db_url == f"sqlite:///{tmp_path}/techscan.db"`, `snapshot_dir == tmp_path / "snapshots"`.
  - "test_file_engine_pragmas": `make_engine(f"sqlite:///{tmp_path}/sub/t.db")` creates `tmp_path/sub`; on a connection `PRAGMA journal_mode` returns `wal`, `PRAGMA foreign_keys` returns `1`, `PRAGMA busy_timeout` returns `5000`.
  - "test_memory_engine_shares_connection": with `make_engine("sqlite:///:memory:")`, a table created on one connection is visible from a second `engine.connect()`.
  - "test_utcnow_is_naive_utc": `utcnow().tzinfo is None` and it is within 5 s of `datetime.now(UTC).replace(tzinfo=None)`.
- verify:
  1. `cd backend && uv sync && uv run pytest tests/test_config_db.py` → expect: exit 0, `5 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check .` → expect: exit 0, `All checks passed!`
  3. `cd backend && uv run pyright` → expect: `0 errors`
- out_of_scope: `models.py` (T2), any CLI code (T17), frontend.

### T2: Add the taxonomy and ORM models
- depends_on: [T1]
- executor: worker
- files: `backend/src/techscan/taxonomy.py` (new), `backend/src/techscan/models.py` (new), `backend/tests/conftest.py` (new), `backend/tests/test_models.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#taxonomy`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#test-fixtures`
- context:
  - T1 provides, in `techscan.db` (import, don't redefine): `Base`, `utcnow() -> datetime`, `make_engine(url) -> Engine`, `make_session_factory(engine) -> sessionmaker[Session]`, `init_db(engine) -> None`; and `techscan.config.Settings`.
  - `models.py` is given in full in `interfaces.md#models`; copy it exactly, including table names and column types.
  - `taxonomy.py`: the dicts and tuples in `interfaces.md#taxonomy`, verbatim, plus these `Literal` aliases, each listing exactly the keys of its dict in the same order: `Pillar` (PILLARS), `Area` (AREAS), `ProfessionalTask` (PROFESSIONAL_TASKS), `EcosystemMechanism` (ECOSYSTEM_MECHANISMS), `TechType` (TECH_TYPES), `Stage` (STAGES), `EvidenceLevel` (EVIDENCE_LEVELS), `Risk` (RISKS), `LabelCode` (LABELS), `ReasonCode` (REASON_CODES), `RiskLevel` (RISK_LEVELS), `Role` (ROLES).
  - `conftest.py` fixtures as in `interfaces.md#test-fixtures`.
- steps:
  1. Write `taxonomy.py`.
  2. Write `models.py`.
  3. Write `backend/tests/conftest.py` with the `engine`, `session_factory`, `session` and `settings` fixtures.
  4. Write `backend/tests/test_models.py`.
- test_cases:
  - "test_init_db_creates_tables": after `init_db`, `sqlalchemy.inspect(engine).get_table_names()` as a set equals `{"users", "sessions", "sources", "queries", "documents", "initiatives", "extractions", "initiative_events", "labels", "queue_items", "llm_calls", "runs"}`.
  - "test_initiative_defaults": `Initiative(name="X")` added and committed has `pillars == []`, `scores == {}`, `checklist == []`, `needs_scoring is True`, `first_seen_at` not None, `label is None`.
  - "test_document_url_unique": two `Document(url="https://a.org/x")` rows raise `sqlalchemy.exc.IntegrityError` on commit.
  - "test_queue_item_unique_per_week": two `QueueItem`s with the same `week_start` and `initiative_id` raise `IntegrityError`.
  - "test_json_list_like_filter": initiatives with `pillars=["A","B"]` and `["C"]`; `select(Initiative).where(cast(Initiative.pillars, String).like('%"B"%'))` returns only the first.
  - "test_taxonomy_literals_match_dicts": for each alias/dict pair, `typing.get_args(alias) == tuple(dict_or_tuple)`.
- verify:
  1. `cd backend && uv run pytest tests/test_models.py` → expect: exit 0, `6 passed`
  2. `cd backend && uv run pytest` → expect: exit 0, no failures
  3. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: query helpers or repositories; any change to `db.py` or `config.py`.

### T3: Add the embedder, the DeepSeek client and the prompts
- depends_on: [T1]
- executor: worker
- files: `backend/src/techscan/embed.py` (new), `backend/src/techscan/llm.py` (new), `backend/src/techscan/prompts/*.md` (new), `backend/tests/test_embed.py` (new), `backend/tests/test_llm.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`, `docs/scanner-mvp/prompts.md`, `docs/scanner-mvp/references/backend-libs.md#deepseek-through-the-openai-sdk`
- context:
  - Contracts, verbatim from `interfaces.md`:
    ```python
    class Embedder(Protocol):
        dim: int
        def embed(self, texts: list[str]) -> np.ndarray: ...
    class FastEmbedEmbedder:
        def __init__(self, model_name: str, cache_dir: Path) -> None: ...
    class HashEmbedder:
        def __init__(self, dim: int = 256) -> None: ...
    def to_blob(vec: np.ndarray) -> bytes: ...
    def from_blob(blob: bytes) -> np.ndarray: ...
    def cosine_top_k(query: np.ndarray, matrix: np.ndarray, k: int) -> list[tuple[int, float]]: ...

    @dataclass
    class LLMResult:
        data: dict[str, Any]; model: str; input_tokens: int; output_tokens: int
    class LLMError(Exception): ...
    class LLMClient(Protocol):
        model: str
        def complete_json(self, *, system: str, user: str, max_tokens: int = 8000) -> LLMResult: ...
    class DeepSeekClient:
        def __init__(self, api_key: str, base_url: str, model: str, timeout_s: float = 120.0,
                     http_client: httpx.Client | None = None) -> None: ...
    class FakeLLM:
        model = "fake-llm"
        def __init__(self, responses: list[dict[str, Any] | Exception | Callable[[str, str], dict[str, Any]]]) -> None: ...
        calls: list[tuple[str, str]]
    def load_prompt(name: str) -> str: ...
    ```
  - `HashEmbedder.embed`: for each text, tokens = `re.findall(r"\w+", text.lower())`; for each token add 1.0 at index `int(hashlib.sha1(token.encode()).hexdigest(), 16) % dim`; then L2-normalise each row (a zero row stays zero). `dim` attribute equals the constructor value.
  - `FastEmbedEmbedder`: `dim = 768`; on first `embed` create `fastembed.TextEmbedding(model_name=..., cache_dir=str(cache_dir))`; stack the vectors as float32 and L2-normalise rows. An empty `texts` list returns an array of shape `(0, 768)` without loading the model.
  - `DeepSeekClient.complete_json` calls `chat.completions.create(model=self.model, messages=[system, user], temperature=0, response_format={"type": "json_object"}, reasoning_effort="low", max_tokens=max_tokens)` on an `openai.OpenAI(api_key=..., base_url=..., timeout=timeout_s, max_retries=2, http_client=http_client)`. It returns `LLMResult(json.loads(content), resp.model, usage.prompt_tokens, usage.completion_tokens)`. Raise `LLMError` with these messages: `"Empty reply from model"` when content is None or blank; `"Invalid JSON from model: <first 200 chars>"` when `json.loads` fails or the result is not a dict; `"Reply cut off at max_tokens"` when `finish_reason == "length"`; `str(exc)` for any `openai.APIError`.
  - `FakeLLM.complete_json` appends `(system, user)` to `calls`, takes the next queued item: an `Exception` is raised, a callable is called with `(system, user)`, a dict is used as is. It returns `LLMResult(data, "fake-llm", 10, 5)`. With nothing queued it raises `LLMError("FakeLLM has no responses left")`.
  - `load_prompt(name)` returns `importlib.resources.files("techscan").joinpath("prompts", f"{name}.md").read_text(encoding="utf-8")`.
  - The three prompt files are in `prompts.md`: copy each code block's content verbatim into `backend/src/techscan/prompts/extract_v1.md`, `merge_v1.md`, `assess_v1.md`.
  - A chat completion body for the mock transport (POST to `https://api.deepseek.com/chat/completions`):
    ```json
    {"id": "x", "object": "chat.completion", "created": 0, "model": "deepseek-flash",
     "choices": [{"index": 0, "message": {"role": "assistant", "content": "{\"ok\": true}"}, "finish_reason": "stop"}],
     "usage": {"prompt_tokens": 12, "completion_tokens": 5, "total_tokens": 17}}
    ```
- steps:
  1. Write `embed.py`.
  2. Write `llm.py`.
  3. Create the three prompt files.
  4. Write `backend/tests/test_embed.py` and `backend/tests/test_llm.py`. Do not construct `FastEmbedEmbedder` with a real download in tests.
- test_cases:
  - "test_hash_embedder_shape_and_norm": `HashEmbedder(64).embed(["a b", "c"])` has shape `(2, 64)`, dtype float32, each row norm 1.0 (±1e-6).
  - "test_hash_embedder_similarity": cosine of "family support app" vs "family support app pilot" is greater than vs "harbour shipping tariffs".
  - "test_hash_embedder_empty_text": `embed([""])` returns a zero row.
  - "test_blob_round_trip": `from_blob(to_blob(v))` equals `v` for a float32 vector.
  - "test_cosine_top_k": with 3 normalised rows, returns the 2 best `(index, similarity)` in descending order; an empty `(0, d)` matrix returns `[]`.
  - "test_fastembed_empty_input_does_not_load": `FastEmbedEmbedder("x", tmp_path).embed([])` returns shape `(0, 768)`.
  - "test_fake_llm_sequence": dict, then callable, then exception, then empty queue behave as specified; `calls` holds 4 entries.
  - "test_deepseek_client_success": MockTransport returns the body above; the result has `data == {"ok": True}`, `input_tokens == 12`, `output_tokens == 5`; the captured request JSON has `temperature == 0`, `response_format == {"type": "json_object"}`, `reasoning_effort == "low"`, `model == "deepseek-flash"`.
  - "test_deepseek_client_invalid_json": content `"not json"` raises `LLMError` whose message starts with `Invalid JSON from model`.
  - "test_deepseek_client_length": `finish_reason` `"length"` raises `LLMError("Reply cut off at max_tokens")`.
  - "test_deepseek_client_api_error": status 400 with `{"error": {"message": "bad"}}` raises `LLMError`.
  - "test_load_prompt": `load_prompt("merge_v1")` starts with `You decide whether two descriptions` and contains `JSON`; each of the 3 prompts contains the word `JSON`.
- verify:
  1. `cd backend && uv run pytest tests/test_embed.py tests/test_llm.py` → expect: exit 0, `12 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- gate:
  1. `cd backend && uv run python -c "from techscan.llm import DeepSeekClient; import os; c=DeepSeekClient(os.environ['DEEPSEEK_API_KEY'],'https://api.deepseek.com','deepseek-flash'); r=c.complete_json(system='Reply in JSON: {\"ok\": true}', user='go'); print(r.data, r.model, r.input_tokens > 0)"` → expect: `{'ok': True} deepseek-flash True`
  2. `cd backend && uv run python -c "from pathlib import Path; from techscan.embed import FastEmbedEmbedder; e=FastEmbedEmbedder('sentence-transformers/paraphrase-multilingual-mpnet-base-v2', Path.home()/'.local/share/techscan/models'); v=e.embed(['family benefit paid automatically','automatic payment of child benefit','port container shipping']); print(v.shape, round(float(v[0]@v[1]),2) > round(float(v[0]@v[2]),2))"` → expect: `(3, 768) True` (first run downloads about 1 GB)
- out_of_scope: prompt wording changes; retry logic beyond the SDK's `max_retries=2`.

### T4: Add the polite HTTP fetcher and text extraction
- depends_on: [T1]
- executor: worker
- files: `backend/src/techscan/fetch/__init__.py` (new), `backend/src/techscan/fetch/http.py` (new), `backend/src/techscan/fetch/text.py` (new), `backend/tests/test_fetch_http.py` (new), `backend/tests/test_fetch_text.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/references/backend-libs.md`, `docs/scanner-mvp/design.md#fetching`
- context:
  - Contracts in `interfaces.md#fetcher` (`FetchResult`, `FetchError`, `RobotsDisallowed`, `Fetcher`, `GDELT_HOST`, `MAX_BYTES`, and the four `text.py` functions). `fetch/__init__.py` is empty.
  - `Fetcher.get` order of work:
    1. Host = `httpx.URL(url).host`. If `check_robots`, load robots for `scheme://host` once per Fetcher (cache by host): GET `/robots.txt` through the same delay logic; status 200 → `RobotFileParser.parse(text.splitlines())`; any other status or `httpx.HTTPError` → allow all. If `not rp.can_fetch(user_agent, url)` raise `RobotsDisallowed(f"Blocked by robots.txt: {url}")`.
    2. Delay: `delay = domain_delays.get(host, per_domain_delay_s)`; if the host was requested before and `clock() - last < delay`, call `sleep(delay - (clock() - last))`. Record `last = clock()` after each request.
    3. Send GET with `params`, plus `If-None-Match: etag` and `If-Modified-Since: last_modified` when given.
    4. `httpx.HTTPError` → `FetchError(f"{type(exc).__name__}: {url}")`. Status 304 → `FetchResult(..., content=b"", not_modified=True)`. Status ≥ 400 → `FetchError(f"HTTP {status} for {url}")`. `len(content) > MAX_BYTES` → `FetchError(f"Response too large: {url}")`.
  - The default client when `client` is None: `httpx.Client(headers={"User-Agent": user_agent}, timeout=timeout_s, follow_redirects=True)`.
  - `html_to_text`: decode bytes as UTF-8 with `errors="replace"`; text = `trafilatura.extract(html, url=url, include_comments=False, include_tables=True, favor_recall=True)`; metadata = `trafilatura.extract_metadata(html_str, default_url=url)`; date `"YYYY-MM-DD"` → `datetime(y, m, d)`; an empty or whitespace text becomes `None`.
  - `pdf_to_text`: as in `references/backend-libs.md#pypdf` (first 200 pages).
  - `normalise_url`: lower-case scheme and host; drop the fragment; drop query parameters whose name starts with `utm_` or equals `fbclid`, `gclid`, `mc_cid`, `mc_eid` (keep the others in order); remove one trailing `/` from the path unless the path is `/`.
  - `content_hash`: SHA-256 hex of `" ".join(text.split())` encoded as UTF-8.
  - The sample HTML used in tests, verified with trafilatura 2.4 to give title `Proactive benefits pilot` and date `2026-11-02`:
    ```python
    SAMPLE_HTML = ("<html><head><title>Proactive benefits pilot</title>"
                   "<meta property='article:published_time' content='2026-11-02'></head><body><nav>Menu</nav>"
                   "<article><h1>Proactive benefits pilot</h1>"
                   + "<p>The ministry launched a proactive family benefit pilot that pays parents automatically "
                     "after birth registration, without an application form.</p>" * 4
                   + "</article><footer>Copyright</footer></body></html>")
    ```
- steps:
  1. Write `fetch/http.py` and `fetch/text.py`.
  2. Write the two test files. Build every `Fetcher` in tests with `client=httpx.Client(transport=httpx.MockTransport(handler))`, `sleep=` a function that records its argument, and `clock=` a fake that returns the next value from a list and keeps returning the last value once the list runs out.
- test_cases:
  - "test_get_returns_content_and_headers": 200 with `ETag: "v1"` and `Last-Modified` gives those values, `content_type`, `status == 200`, `not_modified is False`.
  - "test_robots_disallow_raises": robots `User-agent: *\nDisallow: /private`; `/private/a` raises `RobotsDisallowed`, `/public` succeeds, and `/robots.txt` was requested once.
  - "test_robots_missing_allows": robots 404; the page is fetched.
  - "test_check_robots_false_skips_robots": no request to `/robots.txt` is made.
  - "test_conditional_get_not_modified": request carries `If-None-Match: "v1"`; a 304 gives `not_modified is True` and `content == b""`.
  - "test_http_error_raises_fetch_error": 500 raises `FetchError("HTTP 500 for https://ex.org/a")`.
  - "test_transport_error_raises_fetch_error": handler raises `httpx.ConnectError("x")`; `FetchError` message starts `ConnectError:`.
  - "test_per_domain_delay": `check_robots=False`, clock values `[100.0, 100.5]`; two GETs to `ex.org` → `sleep` called once with `1.5`; a GET to `other.org` adds no sleep.
  - "test_domain_delay_override": `domain_delays={"api.gdeltproject.org": 6.0}`, `check_robots=False`, clock values `[100.0, 101.0]`; the second GET sleeps `5.0`.
  - "test_too_large_raises": a body of `MAX_BYTES + 1` bytes raises `FetchError` starting `Response too large`.
  - "test_html_to_text_extracts_main_text": `SAMPLE_HTML` gives title `Proactive benefits pilot`, text containing `proactive family benefit`, date `datetime(2026, 11, 2)`.
  - "test_html_to_text_empty_page": `"<html><body></body></html>"` gives text `None`.
  - "test_pdf_to_text": `pdf_to_text(minimal_pdf("Hello family support pilot"))` returns `"Hello family support pilot"` (helper from `references/backend-libs.md#pypdf`, defined in the test file).
  - "test_normalise_url": `"HTTPS://Example.ORG/a/b/?utm_source=x&id=3#frag"` → `"https://example.org/a/b?id=3"`; `"https://example.org/"` unchanged; `"https://x.org/p?gclid=1&q=2&fbclid=3"` → `"https://x.org/p?q=2"`.
  - "test_content_hash_ignores_whitespace": `content_hash("a  b\n c") == content_hash("a b c")` and is 64 hex characters.
- verify:
  1. `cd backend && uv run pytest tests/test_fetch_http.py tests/test_fetch_text.py` → expect: exit 0, `15 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: headless browsers, retries, caching to disk (snapshots are T5).

### T5: Fetch pending documents and store snapshots
- depends_on: [T2, T4]
- executor: worker
- files: `backend/src/techscan/fetch/documents.py` (new), `backend/tests/test_fetch_documents.py` (new)
- read_first: `docs/scanner-mvp/design.md#fetching`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/references/backend-libs.md#pypdf`
- context:
  - Signature: `def fetch_pending(session: Session, fetcher: Fetcher, snapshot_dir: Path, limit: int, now: datetime) -> FetchStats` with `FetchStats(fetched=0, failed=0, blocked=0, duplicates=0)` (dataclass, defined in this file).
  - Imports (don't redefine): `Document` from `techscan.models`; `Fetcher`, `FetchError`, `RobotsDisallowed` from `techscan.fetch.http`; `html_to_text`, `pdf_to_text`, `content_hash` from `techscan.fetch.text`.
  - For each `Document` with `status == "new"`, ordered by `discovered_at`, then `id`, up to `limit`:
    1. If `doc.text` is already set (OpenAlex abstracts): set `content_hash` and `fetched_at = now`, make no HTTP request, and go straight to step 7 (the duplicate check, which counts it as `fetched` or `duplicates`).
    2. Else `fetcher.get(doc.url)`. `RobotsDisallowed` → `status = "blocked_robots"`, `status_detail = str(exc)`, `blocked += 1`. Other `FetchError` → `status = "failed"`, `status_detail = str(exc)`, `failed += 1`.
    3. PDF when `"application/pdf" in result.content_type` or `httpx.URL(result.url).path` ends with `.pdf`: `text = pdf_to_text(content)`; else `title, text, published = html_to_text(content, result.url)`.
    4. Snapshot: `digest = sha256(content).hexdigest()`; write to `snapshot_dir / digest[:2] / f"{digest}.{'pdf' if pdf else 'html'}"` (create directories); `doc.snapshot_path` = that path relative to `snapshot_dir`, as a POSIX string; `doc.content_type = result.content_type`.
    5. Empty or `None` text → `status = "failed"`, `status_detail = "No text extracted"`, `failed += 1` (the snapshot is still kept).
    6. Fill `doc.title` and `doc.published_at` only when they are `None`. Set `text`, `content_hash`, `fetched_at = now`.
    7. If another `Document` (different id, status not `new`) has the same `content_hash`: `status = "duplicate"`, `status_detail = f"Same text as document {other.id}"`, `duplicates += 1`. Otherwise `status = "fetched"`, `fetched += 1`.
    8. Commit after each document.
  - A PDF helper for tests is in `references/backend-libs.md#pypdf`.
- steps:
  1. Write `fetch/documents.py`.
  2. Write `backend/tests/test_fetch_documents.py` using the `session` fixture and a `Fetcher` with `MockTransport`, `check_robots` left on (serve `/robots.txt` as 404 unless the test needs a rule) and a no-op `sleep`.
- test_cases:
  - "test_fetch_html_document": an HTML page gives `status == "fetched"`, title filled, `published_at` set, `content_hash` set, and the snapshot file exists with suffix `.html`.
  - "test_fetch_pdf_document": `Content-Type: application/pdf` gives text `Hello family support pilot` and a `.pdf` snapshot.
  - "test_fetch_keeps_existing_text": a document with `text` already set makes no HTTP request (handler asserts if called) and ends `fetched` with `snapshot_path is None`.
  - "test_fetch_failure_marks_failed": 404 gives `status == "failed"`, `status_detail == "HTTP 404 for <url>"`, `stats.failed == 1`.
  - "test_fetch_robots_blocked": robots disallows the path; `status == "blocked_robots"`, `stats.blocked == 1`.
  - "test_fetch_empty_text_failed": `<html><body></body></html>` gives `status_detail == "No text extracted"`.
  - "test_duplicate_content": two URLs serving the same article give the second `status == "duplicate"` and `status_detail == "Same text as document <first id>"`.
  - "test_limit_respected": 3 new documents with `limit=2` leave exactly one `new`.
- verify:
  1. `cd backend && uv run pytest tests/test_fetch_documents.py` → expect: exit 0, `8 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: re-fetching documents that already have a status other than `new`.

### T6: Discover documents from feeds, GDELT and OpenAlex
- depends_on: [T2, T4]
- executor: worker
- spec: outcome
- files: `backend/src/techscan/discover/__init__.py` (new), `backend/src/techscan/discover/feeds.py` (new), `backend/src/techscan/discover/search.py` (new), `backend/tests/test_discover_feeds.py` (new), `backend/tests/test_search.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/references/backend-libs.md#gdelt-doc-20-api`, `docs/scanner-mvp/references/backend-libs.md#openalex-works-api`, `docs/scanner-mvp/references/backend-libs.md#feedparser`
- context:
  - Outcome: feeds and search queries turn into new `Document` rows (`status="new"`) with normalised, unique URLs, without ever raising for one bad source or query.
  - Signatures (from `interfaces.md#pipeline-stages`): `DiscoverStats` dataclass in `discover/feeds.py`; `discover_feeds(session, fetcher, now, max_items_per_source)`; in `discover/search.py`: `SearchHit`, `gdelt_search`, `openalex_search`, `reconstruct_abstract`, `discover_queries(session, fetcher, now, max_items_per_query=25)`. `discover/search.py` imports `DiscoverStats` from `techscan.discover.feeds`.
  - Imports (don't redefine): `Source`, `Query`, `Document` from `techscan.models`; `Fetcher`, `FetchError` from `techscan.fetch.http`; `normalise_url` from `techscan.fetch.text`.
  - `discover_feeds` rules: enabled sources with `kind == "rss"` and `last_polled_at` None or ≤ `now - 20 h`. Call `fetcher.get(url, etag=source.etag, last_modified=source.last_modified)`. Take the first `max_items_per_source` entries with a `link`; skip URLs already in the database or already added in this call; new `Document(url=normalise_url(link), source_id, title, published_at=datetime(*parsed[:6]) or None, language=source.language, status="new", discovered_at=now)`. Store the new `etag` and `last_modified`. Set `last_polled_at = now` after success, 304, and errors alike. Error text: `f"Source {source.name}: {exc}"`. Commit once per source.
  - `gdelt_search`: GET `https://api.gdeltproject.org/api/v2/doc/doc` with `check_robots=False` and params `query=f"{query} sourcelang:{LANG[language]}"`, `mode=artlist`, `format=json`, `maxrecords=str(max_records)`, `timespan`, `sort=datedesc`, where `LANG = {"en": "english", "ja": "japanese", "ko": "korean", "zh": "chinese"}`. A `FetchError` whose message starts `HTTP 429` and any body starting `Please limit requests` raise `FetchError("GDELT rate limited")`. A body that is not JSON raises `FetchError(f"GDELT returned non-JSON: {body[:80]}")`. `{}` gives `[]`. Each article gives `SearchHit(url, title, published_at=datetime.strptime(seendate, "%Y%m%dT%H%M%SZ"), language=language, text=None)`.
  - `openalex_search`: GET `https://api.openalex.org/works` with `check_robots=False` and params `search`, `filter=f"from_publication_date:{from_date.isoformat()}"`, `per-page=str(per_page)`, `select="id,doi,title,publication_date,language,primary_location,abstract_inverted_index"`. Never send `mailto` or an email. Skip works whose abstract is empty. URL = `primary_location.landing_page_url` or `doi` or `id`. `text = f"{title}\n\n{abstract}"`. `published_at` from `publication_date` (`YYYY-MM-DD`).
  - `reconstruct_abstract`: place each word at each of its positions, join by single spaces in position order; `None` or `{}` gives `""`.
  - `discover_queries` rules: enabled queries with `last_run_at` None or ≤ `now - 20 h`. For engine `gdelt`: `timespan = "30d"` if `last_run_at` is None else `"7d"`. For `openalex`: `from_date = (now - timedelta(days=90)).date()`. Keep the first `max_items_per_query` hits per engine. New documents get `query_id`, `title`, `published_at`, `language = hit.language or query.language`, `text = hit.text`. Error text: `f"Query '{query.text}' ({engine}): {exc}"`, then continue with the next engine. Set `last_run_at = now`; `queries_run` counts queries; commit per query.
- steps:
  1. Write `discover/__init__.py` (empty), `discover/feeds.py`, `discover/search.py`.
  2. Write `backend/tests/test_discover_feeds.py` and `backend/tests/test_search.py`, with RSS, GDELT and OpenAlex bodies as inline fixtures shaped like `references/backend-libs.md`.
- test_cases:
  - "test_discover_feeds_creates_documents": an RSS with 3 items (one link with `?utm_source=x`) gives 3 documents with normalised URLs, titles, `published_at`, the source's language and `source_id`; the source's `etag` and `last_polled_at` are stored.
  - "test_discover_feeds_skips_known_urls": a second call at `now + 21 h` with the same feed adds 0.
  - "test_discover_feeds_respects_poll_interval": `last_polled_at = now - 2 h` means no request and `sources_polled == 0`.
  - "test_discover_feeds_not_modified": a 304 adds nothing and updates `last_polled_at`.
  - "test_discover_feeds_records_error": a 500 gives `errors == ["Source <name>: HTTP 500 for <url>"]` and still updates `last_polled_at`.
  - "test_discover_feeds_max_items_and_disabled": 30 entries with `max_items_per_source=20` gives 20; a disabled source is not requested.
  - "test_gdelt_search_parses_articles": two articles give two hits with `published_at == datetime(2026, 12, 24, 5, 30)` for `20261224T053000Z`; the request has `query` ending ` sourcelang:english`, `mode=artlist`, `format=json`.
  - "test_gdelt_search_empty": `{}` gives `[]`.
  - "test_gdelt_rate_limited": both a 429 and a 200 body starting `Please limit requests` raise `FetchError("GDELT rate limited")`.
  - "test_gdelt_non_json": `Your search contained a keyword that was too short.` raises `FetchError` starting `GDELT returned non-JSON:`.
  - "test_reconstruct_abstract": `{"world": [1], "Hello": [0], "again": [2]}` gives `"Hello world again"`; `None` gives `""`.
  - "test_openalex_search": two works (one without abstract) give one hit with the landing URL and text starting with the title; the request has no `mailto` parameter.
  - "test_discover_queries_creates_documents": a query with engines `["gdelt", "openalex"]` creates documents from both with `query_id`, OpenAlex documents carry `text`; `last_run_at == now`; the first call sends `timespan=30d`, a call 21 h later sends `timespan=7d`.
  - "test_discover_queries_continues_after_error": GDELT rate-limited still lets OpenAlex run; `errors == ["Query '<text>' (gdelt): GDELT rate limited"]`.
- verify:
  1. `cd backend && uv run pytest tests/test_discover_feeds.py tests/test_search.py` → expect: exit 0, `14 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: Google News RSS, HTML listing pages, sitemaps, fetching article bodies (T5).

### T7: Add seed sources, queries and the seed loader
- depends_on: [T2]
- executor: worker
- files: `backend/src/techscan/seed/__init__.py` (new), `backend/src/techscan/seed/loader.py` (new), `backend/src/techscan/seed/sources.yaml` (new), `backend/src/techscan/seed/queries.yaml` (new), `backend/tests/test_seed.py` (new)
- read_first: `docs/scanner-mvp/seed-data.md`
- context:
  - Copy the two YAML blocks in `seed-data.md` verbatim (comment lines included) into `sources.yaml` and `queries.yaml`.
  - Signature: `def load_seed(session: Session, sources_path: Path = DEFAULT_SOURCES, queries_path: Path = DEFAULT_QUERIES) -> tuple[int, int]` returning `(number of source entries, number of query entries)`. `DEFAULT_SOURCES = Path(__file__).parent / "sources.yaml"`, `DEFAULT_QUERIES = Path(__file__).parent / "queries.yaml"`.
  - Validate each entry with pydantic models defined in `loader.py`:
    ```python
    class SourceSeed(BaseModel):
        model_config = ConfigDict(extra="forbid")
        name: str; url: str; kind: Literal["rss"]; country: str = Field(min_length=2, max_length=3)
        language: Literal["en", "zh", "ja", "ko"]; tier: int = Field(ge=0, le=8); pillars: list[Pillar] = Field(min_length=1)
        enabled: bool = True
    class QuerySeed(BaseModel):
        model_config = ConfigDict(extra="forbid")
        text: str = Field(min_length=3); pillar: Pillar; language: Literal["en", "zh", "ja", "ko"]
        engines: list[Literal["gdelt", "openalex"]] = Field(min_length=1)
        enabled: bool = True
    ```
    `Pillar` comes from `techscan.taxonomy`. A failing entry raises `ValueError(f"Invalid seed entry {index} in {path.name}: {error}")` (index from 0) before anything is written.
  - Upsert sources by `url` (update name, kind, country, language, tier, pillars, enabled; keep `etag`, `last_modified`, `last_polled_at`). Upsert queries by `text` (update pillar, language, engines, enabled; keep `last_run_at`). Commit once at the end.
- steps:
  1. Create `seed/__init__.py` (empty), `sources.yaml`, `queries.yaml`.
  2. Write `seed/loader.py`.
  3. Write `backend/tests/test_seed.py`.
- test_cases:
  - "test_load_seed_counts": default files return `(28, 30)`; the database then holds 28 sources and 30 queries.
  - "test_load_seed_idempotent": loading twice still gives 28 sources and 30 queries.
  - "test_load_seed_updates_existing": a source with `etag="v1"` keeps its etag when a temp YAML with the same URL and a new name is loaded; the name changes.
  - "test_load_seed_invalid_entry": a temp sources file whose first entry has `tier: x` raises `ValueError` starting `Invalid seed entry 0 in sources.yaml`, and no source is written.
  - "test_seed_files_valid": every default source has `kind == "rss"` and an `https://` URL; URLs are unique; query texts are unique.
- verify:
  1. `cd backend && uv run pytest tests/test_seed.py` → expect: exit 0, `5 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: adding, removing or editing seed entries beyond `seed-data.md`; checking URLs live (T25 gate).

### T8: Add the evidence schema, quote check and prescreen
- depends_on: [T2]
- executor: worker
- files: `backend/src/techscan/extract/__init__.py` (new), `backend/src/techscan/extract/schema.py` (new), `backend/src/techscan/extract/quotecheck.py` (new), `backend/src/techscan/extract/prescreen.py` (new), `backend/tests/test_extract_rules.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#evidence`, `docs/scanner-mvp/design.md#extraction`
- context:
  - `Evidence`, `ExtractionOutput`, `QUOTED_FIELDS` and the lenient-parsing rules are in `interfaces.md#evidence`; write them as given. Literal types come from `techscan.taxonomy` (import, don't redefine).
  - `quote_found(quote, text, threshold=90)`: `q = normalise(quote)`, `t = normalise(text)`; `False` when `len(q) < 4`; `True` when `q in t`; else `rapidfuzz.fuzz.partial_ratio(q, t) >= threshold`.
  - `normalise`: `unicodedata.normalize("NFKC", s)`, lower-case, replace `“ ” „` with `"` and `‘ ’` with `'`, collapse whitespace to single spaces, strip.
  - `apply_quote_check(ev, text)`: work on `ev.model_copy(deep=True)`. For each field in `QUOTED_FIELDS` whose value is not None: if its quote (`supporting_quotes.get(field)`) is missing or not found, record the field in `dropped`, set the value to None (for `initiative_name`, return `(None, ["initiative_name"])` at once) and remove its quote. Return `(copy, dropped)`; `dropped` keeps `QUOTED_FIELDS` order.
  - `prescreen(title, text, language)` returns the first matching reason, else None:
    1. `language` not None and not in `SUPPORTED_LANGUAGES` → `f"Unsupported language: {language}"`.
    2. `len(text.strip())` under 150 for `zh`, `ja`, `ko`, or under 400 otherwise → `f"Too short ({n} characters)"`.
    3. title matches (case-insensitive) any of `r"\bjobs?\b"`, `r"\bvacanc(y|ies)\b"`, `r"\bcareers?\b"`, `r"\bwe'?re hiring\b"`, `r"\bwebinar\b"`, `r"\bregister now\b"` → `f"Excluded title: {title}"`.
- steps:
  1. Write `extract/__init__.py` (empty), `schema.py`, `quotecheck.py`, `prescreen.py`.
  2. Write `backend/tests/test_extract_rules.py`.
- test_cases:
  - "test_evidence_minimal_valid": name, pillars `["A"]`, `what_it_does` of 20 characters validates; lists default to `[]`.
  - "test_evidence_lenient_codes": `pillars=["A","Z","A"]` → `["A"]`; `tech_types=["genai","blockchain","quantum"]` → `["genai","other"]`; `stage="live"` → None; `country="gb"` → `"GB"`; `country="United Kingdom"` → None; `start_date="2025-07"` kept, `"July 2025"` → None; `areas=None` → `[]`.
  - "test_evidence_requires_pillar": `pillars=["Z"]` raises `ValidationError`.
  - "test_extraction_output_max_three": 4 initiatives raise `ValidationError`; `{"initiatives": []}` is valid.
  - "test_quote_found_exact_and_fuzzy": an exact quote with different case and spacing is found; one with a single changed character in a 60-character quote is found; an unrelated sentence is not; a 3-character quote is not.
  - "test_apply_quote_check_drops_unsupported_fields": stage `pilot` with a matching quote is kept; `funding` with a quote not in the text becomes None; `scale` with no quote becomes None; `dropped == ["scale", "funding"]`.
  - "test_apply_quote_check_drops_initiative_without_name_quote": returns `(None, ["initiative_name"])`.
  - "test_prescreen_rules": `language="fr"` → `"Unsupported language: fr"`; 100 English characters → `"Too short (100 characters)"`; 200 Japanese characters pass; title `"Senior social worker jobs"` → `"Excluded title: Senior social worker jobs"`; a normal 500-character English page returns None.
- verify:
  1. `cd backend && uv run pytest tests/test_extract_rules.py` → expect: exit 0, `8 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: LLM calls (T9); translation of quotes.

### T9: Extract evidence from fetched documents with DeepSeek
- depends_on: [T3, T8]
- executor: worker
- files: `backend/src/techscan/extract/extractor.py` (new), `backend/tests/test_extractor.py` (new)
- read_first: `docs/scanner-mvp/design.md#extraction`, `docs/scanner-mvp/prompts.md#user-messages`
- context:
  - Signature and stats (in this file): `PROMPT_VERSION = "extract_v1"`, `MAX_TEXT_CHARS = 30000`, `ExtractStats(rejected, extracted, not_initiative, failed, evidence, input_tokens, output_tokens)` all ints defaulting to 0, `def extract_pending(session, llm: LLMClient, *, limit: int, concurrency: int) -> ExtractStats`.
  - Imports (don't redefine): `Document`, `Source`, `Extraction`, `LlmCall` from `techscan.models`; `LLMClient`, `LLMError`, `LLMResult`, `load_prompt`, `FakeLLM` (tests) from `techscan.llm`; `Evidence`, `ExtractionOutput` from `techscan.extract.schema`; `apply_quote_check` from `techscan.extract.quotecheck`; `prescreen` from `techscan.extract.prescreen`.
  - Flow:
    1. Load up to `limit` documents with `status == "fetched"`, ordered by `fetched_at`, then `id`.
    2. Prescreen each on the main thread (`title`, `text`, `language`); a reason → `status = "rejected"`, `status_detail = reason`, `rejected += 1`.
    3. Build `(system, user)` for the rest on the main thread: `system = load_prompt("extract_v1")`; `user` in the `extract_v1` format from `prompts.md#user-messages` (source name from `Source.name`, else `search result`; `unknown` for missing values; `published_at` as `YYYY-MM-DD`; text cut to `MAX_TEXT_CHARS`).
    4. In a `concurrent.futures.ThreadPoolExecutor(max_workers=concurrency)`, run `_call(llm, system, user)` per document. It calls `llm.complete_json(system=system, user=user)` and validates with `ExtractionOutput.model_validate(result.data)`. On `LLMError` or `ValidationError`, it retries once with `user + f"\n\nYour previous reply was invalid: {str(err)[:500]}\nReply again with one valid JSON object only."`. It returns the parsed output (or the final error) and every `LLMResult`. No database access happens in threads.
    5. Back on the main thread, per document in the original order: write one `LlmCall(purpose="extract", model=llm.model, prompt_version=PROMPT_VERSION, input_tokens, output_tokens, ok=True, document_id)` per result; add tokens to the stats. On final failure also write `LlmCall(ok=False, error=str(err)[:2000])` and set `status = "extract_failed"`, `status_detail = str(err)[:2000]`, `failed += 1`.
    6. On success run `apply_quote_check(ev, doc.text)` for each initiative. Kept ones become `Extraction(document_id, data=kept.model_dump(), dropped_fields=dropped, model=llm.model, prompt_version=PROMPT_VERSION)`. If at least one is kept: `status = "extracted"`, `extracted += 1`, `evidence += kept`. Otherwise `status = "not_initiative"`, `not_initiative += 1`, and `status_detail = "All initiatives failed the quote check"` when the model returned some.
    7. Commit after each document.
- steps:
  1. Write `extract/extractor.py`.
  2. Write `backend/tests/test_extractor.py` with documents inserted directly (`status="fetched"`, `text` set) and `FakeLLM`.
- test_cases:
  - "test_extracts_quoted_initiative": one valid initiative whose quotes appear in the text → document `extracted`, one `Extraction` with `prompt_version == "extract_v1"`, `model == "fake-llm"`, one ok `LlmCall`, stats `extracted == 1, evidence == 1`.
  - "test_drops_unquoted_fields": funding without a quote → `Extraction.data["funding"] is None` and `dropped_fields == ["funding"]`.
  - "test_no_initiative": `{"initiatives": []}` → `not_initiative`, no `Extraction`.
  - "test_all_failed_quote_check": the name quote is not in the text → `not_initiative` with `status_detail == "All initiatives failed the quote check"`.
  - "test_retry_then_success": the first reply misses `pillars`, the second is valid → `extracted`; two `LlmCall` rows; the second user message contains `Your previous reply was invalid`.
  - "test_retry_then_failure": two invalid replies → `extract_failed`, three `LlmCall` rows (2 ok results + 1 failure row), `stats.failed == 1`.
  - "test_llm_error": `LLMError("boom")` twice → `extract_failed` with `status_detail == "boom"`.
  - "test_prescreen_rejects_without_llm_call": a 50-character text → `rejected` with `Too short (50 characters)`, `FakeLLM.calls == []`.
  - "test_user_message_format": the captured user message starts with `Source: search result\nURL: ` and contains `\n\nPage text:\n`; a 40,000-character text is cut so the message holds at most 30,000 characters of it.
  - "test_limit_and_concurrency": 5 documents with `limit=3, concurrency=2` and a callable FakeLLM → exactly 3 processed.
- verify:
  1. `cd backend && uv run pytest tests/test_extractor.py` → expect: exit 0, `10 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: prompt text (T3 owns it); the second "summary supported by quotes" LLM check (later plan).

### T10: Resolve evidence into initiatives
- depends_on: [T3, T8]
- executor: worker
- files: `backend/src/techscan/resolve.py` (new), `backend/tests/test_resolve.py` (new)
- read_first: `docs/scanner-mvp/design.md#entity-resolution`, `docs/scanner-mvp/prompts.md#user-messages`
- context:
  - Signature: `def resolve_pending(session: Session, embedder: Embedder, llm: LLMClient, now: datetime) -> ResolveStats` with `ResolveStats(new=0, merged=0, llm_decisions=0)` (dataclass in this file). Constants: `AUTO_MERGE = 0.92`, `ASK_LLM_MIN = 0.80`, `MERGE_PROMPT_VERSION = "merge_v1"`, `STAGE_ORDER = {"idea": 0, "announced": 1, "pilot": 2, "scaled": 3, "evaluated": 3, "discontinued": 4}`, `EVIDENCE_ORDER = ["none", "anecdote", "descriptive", "quasi_experimental", "rct", "systematic_review"]`.
  - Helpers (public, tested): `initiative_text(name: str, summary: str | None, country: str | None) -> str` returns `f"{name}. {summary or ''} ({country or 'unknown country'})"`; `name_key(name: str) -> str` returns `"".join(ch for ch in name.lower() if ch.isalnum())`.
  - Imports (don't redefine): `Initiative`, `Extraction`, `InitiativeEvent`, `LlmCall` from `techscan.models`; `Embedder`, `to_blob`, `from_blob`, `cosine_top_k` from `techscan.embed`; `LLMClient`, `LLMError`, `load_prompt` from `techscan.llm`; `Evidence` from `techscan.extract.schema`.
  - Flow: load every initiative's id, `name_key`, country and embedding once into lists plus a matrix (shape `(0, embedder.dim)` when empty). For each `Extraction` with `initiative_id is None`, by id: `ev = Evidence.model_validate(ex.data)`; `vec = embedder.embed([initiative_text(ev.initiative_name, ev.what_it_does, ev.country)])[0]`. Countries are compatible when equal or either is None. Then apply the rules of `design.md#entity-resolution` in order (exact name key, then best ≥ `AUTO_MERGE`, then LLM on the top 3 ≥ `ASK_LLM_MIN`, then create).
  - LLM merge question: `system = load_prompt("merge_v1")`, user in the `merge_v1` format from `prompts.md#user-messages` (missing values print as `unknown`). Write an `LlmCall(purpose="merge", prompt_version=MERGE_PROMPT_VERSION, ...)` per call (`ok=False` and `error` on `LLMError`, which counts as "not same"). `llm_decisions` counts calls. `same` must be the boolean `True` to merge.
  - Create: `Initiative(name=ev.initiative_name, country, implementing_org, summary=ev.what_it_does, problem_addressed, target_population, pillars, areas, professional_tasks, ecosystem_mechanisms, tech_types, partners, vendors, funders, risks=ev.risks_noted, stage, evidence_level, start_date, scale, funding, outcomes_claimed, embedding=to_blob(vec), first_seen_at=now, updated_at=now, needs_scoring=True)`, plus `InitiativeEvent(kind="first_seen", to_stage=ev.stage, document_id=ex.document_id, occurred_at=now)`; append it to the in-memory candidate lists so later extractions in the same call can merge into it.
  - Merge: fill `None` scalars (`country`, `implementing_org`, `summary` from `what_it_does`, `problem_addressed`, `target_population`, `start_date`, `scale`, `funding`, `outcomes_claimed`); union list fields keeping existing order then new items; `evidence_level` becomes the higher in `EVIDENCE_ORDER`; when `ev.stage` is set and (`stage` is None or `STAGE_ORDER[ev.stage] > STAGE_ORDER[stage]`), add `InitiativeEvent(kind="stage_change", from_stage=old, to_stage=ev.stage, document_id, occurred_at=now)` and set the stage. Always add an `evidence_added` event; set `needs_scoring=True`, `updated_at=now`. The initiative's embedding does not change.
  - Set `ex.initiative_id`; commit after each extraction.
- steps:
  1. Write `resolve.py`.
  2. Write `backend/tests/test_resolve.py` using `HashEmbedder(256)` and `FakeLLM`. To control similarity exactly, tests may use a small stub embedder class defined in the test file that returns given vectors.
- test_cases:
  - "test_creates_new_initiative": one extraction → one initiative with fields copied, embedding set, `first_seen` event, `stats.new == 1`, `ex.initiative_id` set.
  - "test_exact_name_merge": `"FamilyLink"` and `"Family-Link"` with the same country merge without an LLM call.
  - "test_exact_name_different_country_not_merged": same name, `GB` vs `NZ`, low similarity → two initiatives.
  - "test_auto_merge_high_similarity": a stub embedder giving cosine 0.95 with compatible countries merges with no LLM call.
  - "test_llm_merge_decision": cosine 0.85 and FakeLLM `{"same": true, "reason": "x"}` merges; `llm_decisions == 1`; one `LlmCall` with `purpose == "merge"`.
  - "test_llm_says_different": cosine 0.85 and `{"same": false}` creates a new initiative.
  - "test_llm_error_counts_as_different": `LLMError` creates a new initiative and logs `LlmCall(ok=False)`.
  - "test_merge_updates_fields_and_stage": an existing `pilot` with `funding=None`; merging `scaled` evidence with funding adds a `stage_change` event (`pilot` → `scaled`), fills funding, unions `tech_types`, keeps the higher evidence level, sets `needs_scoring`.
  - "test_merge_does_not_downgrade_stage": existing `scaled`, new `pilot` → stage stays `scaled`, no `stage_change` event.
  - "test_same_batch_merge": two extractions about the same new initiative in one call produce one initiative with two extractions.
  - "test_helpers": `name_key("Family-Link 2.0") == "familylink20"`; `initiative_text("X", None, None) == "X.  (unknown country)"`.
- verify:
  1. `cd backend && uv run pytest tests/test_resolve.py` → expect: exit 0, `11 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: duplicate review items and manual merging; re-embedding existing initiatives.

### T11: Score initiatives and suggest labels
- depends_on: [T3, T2]
- executor: worker
- files: `backend/src/techscan/score.py` (new), `backend/tests/test_score.py` (new)
- read_first: `docs/scanner-mvp/design.md#scoring`, `docs/scanner-mvp/prompts.md#user-messages`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`
- context:
  - Signature: `def score_initiatives(session: Session, llm: LLMClient, now: datetime, concurrency: int = 8) -> int` (returns the number scored). Constants: `ASSESS_PROMPT_VERSION = "assess_v1"`, `WEIGHTS = {"relevance": 0.35, "novelty": 0.20, "evidence": 0.15, "maturity": 0.10, "transferability": 0.20}`, `EVIDENCE_SCORE = {"none": 1, "anecdote": 2, "descriptive": 3, "quasi_experimental": 4, "rct": 5, "systematic_review": 5}` (None → 1), `MATURITY_SCORE = {"idea": 1, "announced": 2, "pilot": 3, "scaled": 5, "evaluated": 4, "discontinued": 2}` (None → 1), `SG_TWIN_SIM = 0.80`, `NEW_DAYS = 14`.
  - Pydantic model for the LLM reply (in this file):
    ```python
    class ScoreWithReason(BaseModel):
        score: int = Field(ge=1, le=5); reason: str
    class ChecklistItem(BaseModel):
        item: Literal["population_scale", "legal_data", "cultural_language", "cost_vendor", "pillar_fit"]
        answer: Literal["yes", "partly", "no", "unknown"]; note: str = ""
    class Assessment(BaseModel):
        relevance: ScoreWithReason; transferability: ScoreWithReason
        checklist: list[ChecklistItem] = []; risk_level: Literal["low", "medium", "high"]; risk_reasons: list[str] = []
    ```
  - Pure helpers (public, tested): `evidence_component(level) -> tuple[int, str]` with reason `f"Evidence level: {level or 'not stated'}"`; `maturity_component(stage) -> tuple[int, str]` with reason `f"Stage: {stage or 'not stated'}"`; `novelty_component(country, first_seen_at, sg_twin_name, now) -> tuple[int, str]` returning `(1, "Singapore initiative (baseline)")` for `SG`, `(1, f"Similar to '{sg_twin_name}' in Singapore")` when a twin is given, `(5, f"First seen {first_seen_at:%d %b %Y}")` within `NEW_DAYS`, else `(3, f"Tracked since {first_seen_at:%d %b %Y}")`; `priority(scores: dict[str, int]) -> float` (weighted sum, `round(..., 2)`); `suggest_label(country, scores, reasons, prio) -> tuple[str, float, str]` implementing the four rules in `design.md#scoring` with the reasons `"Low relevance: <reason>"`, `f"Priority {prio:.2f} is at or above 4.0"`, `f"Priority {prio:.2f} is below 4.0"`.
  - Imports (don't redefine): `Initiative`, `Extraction`, `LlmCall` from `techscan.models`; `from_blob`, `cosine_top_k` from `techscan.embed`; `LLMClient`, `LLMError`, `load_prompt` from `techscan.llm`. Upstream contracts used:
    ```python
    def from_blob(blob: bytes) -> np.ndarray: ...            # float32 vector; Initiative.embedding holds these bytes, rows already L2-normalised
    def cosine_top_k(query: np.ndarray, matrix: np.ndarray, k: int) -> list[tuple[int, float]]: ...   # (row index, similarity), best first
    class LLMClient(Protocol):
        model: str
        def complete_json(self, *, system: str, user: str, max_tokens: int = 8000) -> LLMResult: ...
    @dataclass
    class LLMResult: data: dict[str, Any]; model: str; input_tokens: int; output_tokens: int
    ```
  - `Extraction.data["supporting_quotes"]` is a `dict[str, str]` of field name → quote. "Newest extractions" means `Extraction.created_at` desc, then `id` desc; collect `{"field": k, "quote": v}` items until 10.
  - `LlmCall` rows: `purpose="assess"`, `model=llm.model`, `prompt_version=ASSESS_PROMPT_VERSION`, `initiative_id`; on success `input_tokens`/`output_tokens` from the result and `ok=True`; on failure `ok=False`, `error=str(err)[:2000]`, tokens from the result when the LLM replied (validation error) else 0.
  - In `novelty_component`, the `SG` country rule wins over a twin.
  - Flow: initiatives with `needs_scoring`. SG twins: build a matrix from initiatives with `country == "SG"` that have embeddings; for a non-SG initiative with an embedding, the best match ≥ `SG_TWIN_SIM` gives the twin name (skip itself). SG initiatives skip the LLM (relevance and transferability `3`, reason `"Singapore baseline, not assessed"`, checklist `[]`, risk level None). Others get one `assess_v1` call (user message per `prompts.md#user-messages`, quotes from the newest extractions first) in a `ThreadPoolExecutor(concurrency)`; validation errors and `LLMError` give `LlmCall(ok=False)` and leave `needs_scoring=True` (not counted). On success store `scores` (all five ints), `score_reasons` (five strings), `checklist` (list of dicts), `risk_level`, `risk_reasons`, `priority`, `suggested_label`, `suggested_confidence`, `suggested_reason`, `needs_scoring=False`, and write `LlmCall(purpose="assess", initiative_id, ...)`. Database writes on the main thread only; commit per initiative.
- steps:
  1. Write `score.py`.
  2. Write `backend/tests/test_score.py`.
- test_cases:
  - "test_components": `evidence_component("rct") == (5, "Evidence level: rct")`; `evidence_component(None) == (1, "Evidence level: not stated")`; `maturity_component("evaluated") == (4, "Stage: evaluated")`.
  - "test_novelty_component": the four cases, with `first_seen_at` 3 days and 30 days before `now`.
  - "test_priority": scores all 5 → `5.0`; relevance 4, novelty 5, evidence 3, maturity 3, transferability 4 → `3.95`.
  - "test_suggest_label_rules": SG → `known_in_sg` 0.9; relevance 2 → `not_relevant` 0.85 with reason `Low relevance: …`; priority 4.4 → `shortlist` with confidence `0.7`; priority 3.0 → `file` with `0.95`.
  - "test_score_initiative_with_llm": a GB initiative and FakeLLM reply (relevance 5, transferability 4, risk medium, 5 checklist items) → `needs_scoring is False`, `scores` has 5 keys, `priority` set, an `assess` `LlmCall`; the user message is JSON containing `"name"`.
  - "test_sg_initiative_skips_llm": an SG initiative is scored with no LLM call and `suggested_label == "known_in_sg"`.
  - "test_sg_twin_sets_low_novelty": a GB initiative whose embedding equals an SG initiative's gets novelty 1 with reason `Similar to '<SG name>' in Singapore` and suggestion `known_in_sg`.
  - "test_invalid_assessment_left_for_retry": a reply missing `relevance` leaves `needs_scoring is True`, returns 0, logs `LlmCall(ok=False)`.
- verify:
  1. `cd backend && uv run pytest tests/test_score.py` → expect: exit 0, `8 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: few-shot examples and fitted weights (later plans).

### T12: Build the weekly review queue
- depends_on: [T2]
- executor: worker
- files: `backend/src/techscan/queue.py` (new), `backend/tests/test_queue.py` (new)
- read_first: `docs/scanner-mvp/design.md#weekly-review-queue`
- context:
  - Signatures: `def week_start_for(now: datetime, tz: str) -> date` (now is naive UTC; convert with `now.replace(tzinfo=UTC).astimezone(ZoneInfo(tz))`, return that local date minus its weekday); `def build_queue(session, week_start: date, size: int, rng: random.Random, replace_pending: bool = False) -> int` (returns items created). Also `def week_start_utc(week_start: date, tz: str) -> datetime`: local Monday 00:00 converted to naive UTC (used by the API to mean "this week").
  - Imports: `Initiative`, `QueueItem` from `techscan.models`.
  - Rules in `design.md#weekly-review-queue`. With `replace_pending=False` and any item already in the week, return 0. With `replace_pending=True`, delete the week's `pending` items, then fill `size - done_count` slots; done items keep their positions and new positions continue after the highest existing one. "Never queued before" means no `QueueItem` for the initiative in any week, after the deletion.
  - Explore sampling: candidates with `priority < 3.0` not already chosen, sorted by id, then `rng.sample(candidates, min(n, len(candidates)))`.
  - Uncertain order: `suggested_confidence` asc, then `priority` desc, then `id` desc. Slots to fill are `max(0, size - done_count)`.
  - `build_queue(session: Session, ...)` commits its deletions and inserts before returning.
- steps:
  1. Write `queue.py`.
  2. Write `backend/tests/test_queue.py`.
- test_cases:
  - "test_week_start_for_timezone": `now = datetime(2026, 12, 20, 17, 0)` UTC (Monday 01:00 in Singapore) → `date(2026, 12, 21)`; `datetime(2026, 12, 20, 15, 0)` UTC → `date(2026, 12, 14)`.
  - "test_week_start_utc": `week_start_utc(date(2026, 12, 21), "Asia/Singapore") == datetime(2026, 12, 20, 16, 0)`.
  - "test_queue_mix": 60 eligible initiatives with varied priority and confidence, size 35 → 21 `top`, 9 `uncertain`, 5 `explore`; positions 1..35; tops are the 21 highest priorities in order; explore items all have priority < 3.0.
  - "test_excludes_ineligible": labelled, unscored, `known_in_sg` and previously queued initiatives are not queued.
  - "test_short_pools_fill_from_top": 10 eligible, none below 3.0, size 35 → 10 items, none `explore`.
  - "test_existing_week_returns_zero": a second call for the same week returns 0.
  - "test_replace_pending_keeps_done": 5 items with 2 `done`; rebuild with size 5 → the 2 done items remain at their positions, 3 new pending items follow with higher positions, and none of the deleted pending initiatives are excluded as "previously queued".
  - "test_explore_is_deterministic_with_seed": two runs with `random.Random(1)` on copies of the data pick the same explore ids.
- verify:
  1. `cd backend && uv run pytest tests/test_queue.py` → expect: exit 0, `8 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: active-learning beyond the fixed mix; possible-duplicate items.

### T13: Add local accounts, passwords and sessions
- depends_on: [T2]
- executor: worker
- review: opus
- files: `backend/src/techscan/auth.py` (new), `backend/tests/test_auth.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/references/backend-libs.md#argon2-cffi`
- context:
  - Signatures and messages in `interfaces.md#auth`. Imports: `User`, `UserSession` from `techscan.models`; `ROLES` from `techscan.taxonomy`.
  - `hash_password` uses one module-level `argon2.PasswordHasher()`. `verify_password` returns False on `VerifyMismatchError`, `VerificationError` or `InvalidHashError`.
  - `create_user` validates in this order: username pattern, password length, role, duplicate username. It stores `password_hash`, commits and returns the user.
  - `authenticate` returns None for an unknown user or a wrong password. For an unknown user it still calls `verify_password` once against a fixed dummy hash, so timing does not reveal which usernames exist.
  - `create_session`: `token = secrets.token_urlsafe(32)`; store `UserSession(token_hash=sha256(token).hexdigest(), user_id, created_at=now, expires_at=now + timedelta(days=days))`; commit; return the raw token.
  - `user_for_token`: look up by hash; None if missing or `expires_at <= now`; expired rows are deleted when found.
  - `delete_session`: delete the row for the token's hash if present; commit.
- steps:
  1. Write `auth.py`.
  2. Write `backend/tests/test_auth.py`.
- test_cases:
  - "test_hash_and_verify": the hash differs from the password; verify works with the right password, fails with a wrong one and with a non-argon2 string.
  - "test_create_user_validation": each of the four `ValueError` messages from `interfaces.md#auth` is raised for `"Al"`, a 9-character password, role `"admin"`, and a repeated username.
  - "test_authenticate": right password returns the user; wrong password and unknown username return None.
  - "test_session_round_trip": `create_session` returns a token not stored in plain text (`UserSession.token_hash == sha256(token)`); `user_for_token` returns the user before expiry.
  - "test_session_expired": at `now + 31 days` `user_for_token` returns None and the row is gone.
  - "test_delete_session": after `delete_session`, `user_for_token` returns None.
- verify:
  1. `cd backend && uv run pytest tests/test_auth.py` → expect: exit 0, `6 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: HTTP routes (T14); password reset; login rate limiting.

### T14: Add the API app, auth routes and static serving
- depends_on: [T13, T24]
- executor: worker
- review: opus
- files: `backend/src/techscan/api/app.py` (new), `backend/src/techscan/api/deps.py` (new), `backend/src/techscan/api/routes_auth.py` (new), `backend/src/techscan/api/routes_read.py` (new), `backend/src/techscan/api/routes_review.py` (new), `backend/tests/test_api_auth.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/design.md#api-and-dashboard`
- context:
  - T13 provides in `techscan.auth` (import, don't redefine):
    ```python
    SESSION_COOKIE = "ts_session"
    def create_user(session: Session, username: str, password: str, role: str) -> User: ...
    def authenticate(session: Session, username: str, password: str) -> User | None: ...
    def create_session(session: Session, user: User, days: int, now: datetime) -> str: ...
    def user_for_token(session: Session, token: str, now: datetime) -> User | None: ...
    def delete_session(session: Session, token: str) -> None: ...
    ```
  - T24 provides `techscan/api/__init__.py` and, in `techscan.api.schemas`, `Me` (`id: int, username: str, role: str`), `LoginRequest` (`username: str, password: str`), `iso`, `to_summary` and every other response model. Import them; don't redefine.
  - `create_app(settings: Settings | None = None, session_factory: sessionmaker[Session] | None = None, now_fn: Callable[[], datetime] = utcnow) -> FastAPI`. `settings = settings or get_settings()`. With no `session_factory`, build one from `settings.db_url` (`make_engine`, `init_db`, `make_session_factory`). Store `settings`, `session_factory` and `now_fn` on `app.state`. Include `routes_auth.router`, `routes_read.router`, `routes_review.router`; each module defines `router = APIRouter(prefix="/api")`. `routes_read.py` and `routes_review.py` contain only the router in this task (T15 and T16 fill them).
  - Static serving, only when `settings.static_dir` is set and `static_dir / "index.html"` exists: register last a `GET /{path:path}` handler. `path` starting with `api/` or equal to `api` → `JSONResponse({"detail": "Not Found"}, 404)`. Else resolve `static_dir / path`; if it is a file inside `static_dir.resolve()` (`is_relative_to`), return `FileResponse` of it, otherwise `FileResponse(static_dir / "index.html")`.
  - `deps.py`: `get_db(request: Request) -> Iterator[Session]` (session from `request.app.state.session_factory()`, closed after); `current_user(request: Request, db: Session = Depends(get_db)) -> User` reads cookie `SESSION_COOKIE`, calls `user_for_token(db, token, request.app.state.now_fn())`, raises `HTTPException(401, "Not signed in")`; `require_reviewer(user: User = Depends(current_user)) -> User` raises `HTTPException(403, "Reviewer role required")` unless `role == "reviewer"`.
  - `routes_auth.py`: `POST /api/auth/login` (`LoginRequest`) → `authenticate`; failure → 401 `Invalid username or password`; success → `create_session(db, user, settings.session_days, request.app.state.now_fn())`, set the cookie (`key=SESSION_COOKIE`, `httponly=True`, `samesite="lax"`, `path="/"`, `max_age=settings.session_days * 86400`, `secure=settings.cookie_secure`), return `Me`. `POST /api/auth/logout` → `delete_session` if a cookie is present, `delete_cookie(SESSION_COOKIE, path="/")`, 204. `GET /api/auth/me` → `Me` (needs `current_user`).
  - Other imports: `Settings`, `get_settings` from `techscan.config`; `make_engine`, `make_session_factory`, `init_db`, `utcnow` from `techscan.db`; `User` from `techscan.models`.
  - Test app: `create_app(settings, session_factory)` with the conftest fixtures (`settings`, `session_factory`, `session`); `TestClient(app)`.
- steps:
  1. Write `api/deps.py`, `api/routes_auth.py`, stub `api/routes_read.py` and `api/routes_review.py`, `api/app.py`.
  2. Write `backend/tests/test_api_auth.py`.
- test_cases:
  - "test_login_sets_cookie": correct credentials → 200 with `{"id", "username", "role"}`; the `set-cookie` header contains `ts_session=`, `HttpOnly`, `SameSite=lax`, `Max-Age=2592000`, `Path=/`, and not `Secure`.
  - "test_login_wrong_password": 401 `{"detail": "Invalid username or password"}`.
  - "test_me_requires_session": no cookie → 401 `{"detail": "Not signed in"}`; after login → 200 with the username.
  - "test_logout_clears_session": after logout `GET /api/auth/me` returns 401 and the session row is gone.
  - "test_expired_session": `now_fn` moved 31 days ahead → 401.
  - "test_require_reviewer": a route added in the test (`app.add_api_route("/api/test-reviewer", ...)` with `Depends(require_reviewer)`) returns 403 `Reviewer role required` for a viewer and 200 for a reviewer.
  - "test_static_serving": `static_dir` with `index.html` and `assets/app.js` → `GET /` and `GET /library` return the index HTML, `GET /assets/app.js` returns the JS, `GET /api/nope` returns 404 JSON, `GET /..%2f..%2fetc%2fpasswd` returns the index HTML.
  - "test_no_static_when_dir_missing": with `static_dir=None`, `GET /` returns 404.
- verify:
  1. `cd backend && uv run pytest tests/test_api_auth.py` → expect: exit 0, `8 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: read and review endpoints (T15, T16); `schemas.py` (T24); CORS (the dashboard is same-origin).

### T24: Add the API response schemas
- depends_on: [T2]
- executor: worker
- files: `backend/src/techscan/api/__init__.py` (new), `backend/src/techscan/api/schemas.py` (new), `backend/tests/test_schemas.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - `api/__init__.py` is empty.
  - `schemas.py`: pydantic models named exactly as the TypeScript types in `interfaces.md#http-api`, with the same fields: `Me`, `CodeLabel`, `MetaLabel` (`CodeLabel` plus `key: str`), `Meta`, `InitiativeSummary`, `EvidenceItem`, `TimelineEvent`, `LabelEntry`, `ChecklistEntry`, `InitiativeDetail` (subclass of `InitiativeSummary`), `InitiativePage`, `OverviewKpis`, `OverviewUpdate`, `PillarWeek` (`week_start: str, A: int, B: int, C: int`), `LastRun`, `Overview`, `QueueEntry`, `ReviewQueue`, plus request models `LoginRequest` (`username: str`, `password: str`) and `LabelRequest`.
  - Datetime fields are `str` (or `str | None`) built with `iso(dt: datetime | None) -> str | None` (`dt.replace(microsecond=0).isoformat() + "Z"`; None stays None). Dates are `str` in `YYYY-MM-DD`. `scores` is `dict[str, int]`; `score_reasons` is `dict[str, str]`.
  - `LabelRequest`: `label: LabelCode`, `reason_code: ReasonCode | None = None`, `note: str | None = Field(default=None, max_length=2000)`. `LabelCode` and `ReasonCode` are `Literal` aliases imported from `techscan.taxonomy`.
  - `to_summary(initiative: Initiative, evidence_count: int) -> InitiativeSummary` copies the fields of the same names; `summary` from `Initiative.summary`; `first_seen_at = iso(initiative.first_seen_at)`. `Initiative` comes from `techscan.models`.
- steps:
  1. Write `api/__init__.py` and `api/schemas.py`.
  2. Write `backend/tests/test_schemas.py`.
- test_cases:
  - "test_iso_format": `iso(datetime(2026, 12, 21, 3, 0, 0, 123))` is `"2026-12-21T03:00:00Z"`; `iso(None)` is None.
  - "test_to_summary": an initiative with pillars, scores and `first_seen_at = datetime(2026, 12, 21, 3, 0)` gives a summary with the same id, name, pillars, scores, `first_seen_at == "2026-12-21T03:00:00Z"` and the given `evidence_count`.
  - "test_label_request_validation": `{"label": "maybe"}` and `{"label": "file", "reason_code": "nope"}` raise `ValidationError`; `{"label": "file"}` gives `reason_code is None` and `note is None`; a 2,001-character note raises.
- verify:
  1. `cd backend && uv run pytest tests/test_schemas.py` → expect: exit 0, `3 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: routes (T14–T16).

### T15: Add the read API: overview, initiatives, meta and snapshots
- depends_on: [T14, T12, T24]
- executor: worker
- spec: outcome
- files: `backend/src/techscan/api/routes_read.py`, `backend/tests/test_api_read.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - Outcome: `GET /api/meta`, `/api/overview`, `/api/initiatives`, `/api/initiatives/{id}` and `/api/documents/{id}/snapshot` return the shapes and follow the rules in `interfaces.md#http-api`, for signed-in users only.
  - T14 provides (import, don't redefine): `router` already declared in `api/routes_read.py` as `APIRouter(prefix="/api")`; `get_db`, `current_user` from `techscan.api.deps`. T24 provides every response model plus `iso` and `to_summary` in `techscan.api.schemas` (`interfaces.md#api-app`). T12 provides `week_start_for(now, tz) -> date` and `week_start_utc(week_start, tz) -> datetime` in `techscan.queue`. Taxonomy dicts from `techscan.taxonomy`.
  - Use `request.app.state.now_fn()` for "now" and `request.app.state.settings` for `timezone` and `snapshot_dir`.
  - JSON list filters use `cast(Initiative.pillars, String).like(f'%"{code}"%')` (same for `tech_types`). `q` uses `func.lower(column).like(f"%{q.lower()}%")` over `name`, `summary` and `implementing_org`, ORed. `label=unlabelled` means `label is None`. Sorting: `priority` → `Initiative.priority.is_(None)`, then `priority desc`, then `id desc`; `recent` → `first_seen_at desc, id desc`; `name` → `func.lower(name) asc, id desc`. Validate `page ≥ 1` and `1 ≤ page_size ≤ 100` with `Query(...)` bounds (422 otherwise).
  - `evidence_count` comes from one grouped count query per page, not one query per row.
  - Detail: evidence joins `Extraction` → `Document` → `Source` (for `source_name`); `quotes` = that extraction's `data["supporting_quotes"]`; `has_snapshot` = `snapshot_path is not None`; newest `fetched_at` first. Timeline oldest first; labels newest first with `username` from `User`. 404 `Initiative not found`.
  - Snapshot: `FileResponse(settings.snapshot_dir / doc.snapshot_path, media_type=doc.content_type or "application/octet-stream", headers={"Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff"})`; 404 `Snapshot not found` when the document, its `snapshot_path` or the file is missing.
  - Overview rules in `interfaces.md#http-api` ("Rules behind the numbers"). `new_by_pillar`: the 12 weeks ending with the current one, oldest first, counting initiatives by `first_seen_at` per pillar (an initiative with two pillars counts in both). `last_run`: newest `Run` by `started_at`; `new_documents` and `initiatives_new` from its `stats` (0 when missing).
- steps:
  1. Implement the five endpoints in `api/routes_read.py`.
  2. Write `backend/tests/test_api_read.py` with a fixed `now_fn` (`datetime(2026, 12, 23, 4, 0)`, a Wednesday) and rows inserted directly.
- test_cases:
  - "test_read_endpoints_require_login": each of the five endpoints returns 401 without a session.
  - "test_meta": labels carry keys `"1"`–`"5"` in taxonomy order; `countries` is the sorted distinct initiative countries.
  - "test_overview_counts": initiatives first seen this week and last week, one `stage_change` event this week, 3 pending and 1 done queue item this week, one `shortlist` and one `trial_candidate` label → `new_this_week`, `updates_this_week == 1`, `to_review == 3`, `review_minutes_left == 5`, `shortlisted == 2`; `top_picks` ordered by priority; `new_by_pillar` has 12 entries ending with `week_start == "2026-12-21"`.
  - "test_overview_pillar_filter": `?pillar=C` counts only pillar C initiatives in `new_this_week` and `top_picks`.
  - "test_overview_last_run": the newest run's status and stats appear; no runs gives `last_run == null`.
  - "test_initiatives_filters": `q` (case-insensitive, matches org), `pillar`, `country`, `stage`, `tech`, `label=unlabelled` and `label=shortlist` each narrow the list correctly.
  - "test_initiatives_sort_and_paging": `sort=priority` puts null priority last; `sort=recent` and `sort=name` order correctly; `page=2&page_size=2` returns the right slice and `total`; `page_size=0` → 422.
  - "test_initiative_detail": evidence with quotes, `source_name` and `has_snapshot`, timeline oldest first, labels newest first with usernames, `evidence_count` matches.
  - "test_initiative_not_found": 404 `{"detail": "Initiative not found"}`.
  - "test_snapshot": a file under `snapshot_dir` is returned with its content type and `Content-Security-Policy: sandbox`; a document without `snapshot_path` → 404 `Snapshot not found`.
- verify:
  1. `cd backend && uv run pytest tests/test_api_read.py` → expect: exit 0, `10 passed`
  2. `cd backend && uv run pytest` → expect: exit 0, all tests pass
  3. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: review endpoints (T16); `schemas.py` (T14 owns it; every model this task needs is already there).

### T16: Add the review API: queue, label and undo
- depends_on: [T14, T12, T24]
- executor: worker
- files: `backend/src/techscan/api/routes_review.py`, `backend/tests/test_api_review.py` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#models`
- context:
  - T14 provides (import, don't redefine): `router` already declared in `api/routes_review.py`; `get_db`, `current_user`, `require_reviewer` from `techscan.api.deps`. T24 provides `ReviewQueue`, `QueueEntry`, `InitiativeSummary`, `LabelRequest`, `to_summary(initiative, evidence_count)` in `techscan.api.schemas`. T12 provides `week_start_for` in `techscan.queue`.
  - `GET /api/review/queue` (any signed-in user): `week = week_start_for(now, settings.timezone)`; items of that week ordered by `position`, each with `to_summary(initiative, evidence_count)`; `total`, `done`, `minutes_left = ceil(pending * 1.5)`.
  - `POST /api/initiatives/{id}/label` (`require_reviewer`, body `LabelRequest`): 404 `Initiative not found`; add `Label(initiative_id, user_id, label, reason_code, note, suggested_label=initiative.suggested_label, created_at=now)`; set `initiative.label`, `labelled_at = now`; this week's `QueueItem` for the initiative, if any, becomes `done`; commit; return the summary.
  - `DELETE /api/initiatives/{id}/label` (`require_reviewer`): 404 as above; no labels → 409 `No label to undo`; delete the newest `Label` (highest `created_at`, then `id`); set `initiative.label` to the next newest label or None (`labelled_at` to its `created_at` or None); when the label becomes None, this week's queue item goes back to `pending`; commit; return the summary.
  - Invalid `label` or `reason_code` values give 422 through `LabelRequest`.
- steps:
  1. Implement the three endpoints in `api/routes_review.py`.
  2. Write `backend/tests/test_api_review.py` with a fixed `now_fn`.
- test_cases:
  - "test_queue_shape": 3 items (1 done) → `total == 3`, `done == 1`, `minutes_left == 3`, items in position order with `initiative.name`.
  - "test_queue_other_weeks_hidden": items from last week are not returned.
  - "test_label_marks_done": POST `{"label": "shortlist"}` → 200 with `label == "shortlist"`; a `Label` row with `suggested_label` copied; the queue item is `done`.
  - "test_label_with_reason_and_note": reason and note are stored.
  - "test_label_validation": `{"label": "maybe"}` → 422; `{"label": "file", "reason_code": "nope"}` → 422; unknown id → 404.
  - "test_viewer_cannot_label": a viewer gets 403 `Reviewer role required` on POST and DELETE.
  - "test_undo_to_previous_label": labels `file` then `shortlist`; DELETE → `label == "file"`, the queue item stays `done`.
  - "test_undo_to_none_reopens": one label; DELETE → `label is None`, queue item `pending`.
  - "test_undo_without_label": 409 `{"detail": "No label to undo"}`.
- verify:
  1. `cd backend && uv run pytest tests/test_api_review.py` → expect: exit 0, `9 passed`
  2. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: editing initiative fields; bulk labelling.

### T17: Wire the pipeline run
- depends_on: [T5, T6, T9, T10, T11, T12, T14, T16]
- executor: worker
- spec: outcome
- files: `backend/src/techscan/pipeline.py` (new), `backend/tests/test_pipeline.py` (new)
- read_first: `docs/scanner-mvp/design.md#pipeline-run`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#models`, `docs/scanner-mvp/interfaces.md#embeddings`, `docs/scanner-mvp/interfaces.md#llm`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#evidence`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/interfaces.md#http-api`
- context:
  - Outcome: `run_pipeline` runs every stage in order, records a `Run` with stats, never raises, and refuses to overlap a running run.
  - Upstream functions (import, don't redefine), with their modules: `discover_feeds` (`techscan.discover.feeds`), `discover_queries` (`techscan.discover.search`), `fetch_pending` (`techscan.fetch.documents`), `Fetcher`, `GDELT_HOST` (`techscan.fetch.http`), `extract_pending` (`techscan.extract.extractor`), `resolve_pending` (`techscan.resolve`), `score_initiatives` (`techscan.score`), `week_start_for`, `build_queue` (`techscan.queue`), `DeepSeekClient`, `FakeLLM`, `load_prompt` (`techscan.llm`), `FastEmbedEmbedder`, `HashEmbedder` (`techscan.embed`), `Settings` (`techscan.config`), `utcnow` (`techscan.db`), `Run`, `Source`, `Query`, `LlmCall` (`techscan.models`). Tests also use `create_user` (`techscan.auth`) and `create_app` (`techscan.api.app`). Signatures are in the `read_first` sections.
  - `run_pipeline` (signature in `interfaces.md#pipeline-stages`):
    1. `now = now_fn()`. In one session: if a `Run` with `status == "running"` started after `now - 6 h` exists, return `RunSummary(None, "skipped", {}, "Another run is in progress")`. Else add `Run(status="running", started_at=now)` and commit. Note `max_llm_id` = the highest `LlmCall.id` so far (0 if none).
    2. Defaults when not injected: `Fetcher(settings.user_agent, settings.request_timeout_s, settings.per_domain_delay_s, domain_delays={GDELT_HOST: 6.0})`; `DeepSeekClient(settings.deepseek_api_key, settings.deepseek_base_url, settings.deepseek_model)`, but when the key is empty the run fails with error `DEEPSEEK_API_KEY is not set`; `FastEmbedEmbedder(settings.embed_model, settings.model_cache_dir)`; `random.Random()`.
    3. Stages in the order of `design.md#pipeline-run`: `discover_feeds(session, fetcher, now, settings.max_items_per_source)`, `discover_queries(session, fetcher, now)` (default 25 per query), `fetch_pending(session, fetcher, settings.snapshot_dir, settings.max_fetch_per_run, now)`, `extract_pending(session, llm, limit=settings.max_llm_docs_per_run, concurrency=settings.llm_concurrency)`, `resolve_pending(session, embedder, llm, now)`, `score_initiatives(session, llm, now, settings.llm_concurrency)`, `build_queue(session, week_start_for(now, settings.timezone), settings.queue_size, rng)`. `skip_discover=True` skips the first two.
    4. Stats keys, all present on `success` and `failed` (0 for stages not reached): `sources_polled`, `queries_run`, `new_documents`, `fetched`, `fetch_failed`, `blocked`, `duplicates`, `rejected`, `extracted`, `not_initiative`, `extract_failed`, `evidence`, `initiatives_new`, `initiatives_merged`, `merge_llm_calls`, `scored`, `queued`, `llm_input_tokens`, `llm_output_tokens` (sums over `LlmCall` rows with `id > max_llm_id`), `errors` (first 50 discovery errors).
    5. Success: `status="success"`, `finished_at = now_fn()`, `stats`; any exception: `status="failed"`, `error` = last 2,000 characters of `traceback.format_exc()`, `finished_at`, `stats`; return the summary without raising. Close a fetcher that the function created.
  - Response shapes the offline test's `FakeLLM` must return:
    - extract: `{"initiatives": [{"initiative_name": ..., "country": "GB", "pillars": ["A"], "what_it_does": ..., "stage": "pilot", "supporting_quotes": {"initiative_name": "<text copied from the page>", "country": "<text copied from the page>", "stage": "<text copied from the page>"}}]}` (other `Evidence` fields optional).
    - merge: `{"same": false, "reason": "x"}`.
    - assess: `{"relevance": {"score": 5, "reason": "r"}, "transferability": {"score": 4, "reason": "t"}, "checklist": [], "risk_level": "low", "risk_reasons": []}`.
    - `FakeLLM` consumes one queued item per call, so queue the same callable many times: `FakeLLM([handler] * 50)`. The handler picks the reply by comparing `system` with `load_prompt("extract_v1")`, `load_prompt("merge_v1")` and `load_prompt("assess_v1")`.
  - Offline end-to-end test `test_offline_end_to_end`: insert one `Source` (rss) and one `Query` (`engines=["gdelt"]`); serve the RSS (2 items), two article pages and a GDELT JSON (`{"articles": []}`) through a `Fetcher` built with `httpx.MockTransport` (robots 404) and a no-op `sleep`. Each article page has at least 400 characters of main text, so it passes the prescreen. Use `HashEmbedder()`, a fixed `now_fn` and `rng=random.Random(0)`. Run `run_pipeline`. Status is `success`, at least one initiative exists, and the queue for the week has at least one item. Then call `create_user(session, "kyle", "longenough1", "reviewer")`, build `create_app(settings, session_factory, now_fn=...)`, sign in with `TestClient`, and check that `GET /api/review/queue` returns those items.
- steps:
  1. Write `pipeline.py`.
  2. Write `backend/tests/test_pipeline.py`.
- test_cases:
  - "test_offline_end_to_end": as above.
  - "test_run_skipped_when_running": a `running` run started 1 h ago → `status == "skipped"`; one started 7 h ago does not block.
  - "test_run_failure_recorded": with a `FakeLLM`, `HashEmbedder` and a mock-transport `Fetcher` injected, and `monkeypatch.setattr("techscan.pipeline.fetch_pending", boom)` where `boom` raises `RuntimeError("boom")` → `status == "failed"`, and the `Run` row has `status == "failed"` and `error` containing `boom`.
  - "test_missing_api_key_fails_run": no LLM injected and `deepseek_api_key=""` → `failed` with `DEEPSEEK_API_KEY is not set` in `error`.
  - "test_skip_discover": `skip_discover=True` makes no feed or search requests and reports `sources_polled == 0`.
- verify:
  1. `cd backend && uv run pytest tests/test_pipeline.py` → expect: exit 0, `5 passed`
  2. `cd backend && uv run pytest` → expect: exit 0, every test passes
  3. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
- out_of_scope: changing any stage module; the CLI and scheduler (T25).

### T25: Add the scheduler and the techscan CLI
- depends_on: [T17, T7, T13, T14]
- executor: worker
- spec: outcome
- files: `backend/src/techscan/scheduler.py` (new), `backend/src/techscan/cli.py` (new), `backend/tests/test_scheduler.py` (new), `backend/tests/test_cli.py` (new)
- read_first: `docs/scanner-mvp/design.md#scheduler`, `docs/scanner-mvp/interfaces.md#cli`, `docs/scanner-mvp/interfaces.md#settings`, `docs/scanner-mvp/interfaces.md#pipeline-stages`, `docs/scanner-mvp/interfaces.md#fetcher`, `docs/scanner-mvp/interfaces.md#auth`, `docs/scanner-mvp/interfaces.md#api-app`, `docs/scanner-mvp/references/backend-libs.md#typer`
- context:
  - Outcome: `techscan serve` serves the API and dashboard and runs the pipeline daily in a background thread; every command in `interfaces.md#cli` works with the output given there.
  - Upstream (import, don't redefine): `run_pipeline`, `RunSummary` (`techscan.pipeline`); `load_seed` (`techscan.seed.loader`, returns `(sources, queries)`); `create_user(session, username, password, role)` (`techscan.auth`); `create_app(settings)` (`techscan.api.app`); `Fetcher` (`techscan.fetch.http`); `week_start_for`, `build_queue` (`techscan.queue`); `Settings`, `get_settings` (`techscan.config`); `make_engine`, `make_session_factory`, `init_db`, `utcnow` (`techscan.db`); `Run`, `Source` (`techscan.models`).
  - `scheduler.py`: `def is_due(last_success_finished: datetime | None, now: datetime, interval_hours: int) -> bool` (True when None or `now - last >= timedelta(hours=interval_hours)`); `class PipelineScheduler(threading.Thread)` with `__init__(self, session_factory, settings, run=run_pipeline, check_minutes: float = 30, first_delay_s: float = 60, now_fn=utcnow)`, `daemon=True`, a `threading.Event` for `stop()`, and `run()` that waits `first_delay_s` (on the event), then loops: read the newest `Run` with `status == "success"` (by `finished_at`), call `self._run(session_factory, settings)` when `is_due(..., settings.run_interval_hours)`, then wait `check_minutes * 60` s or until stopped. Exceptions from the run function are logged with `logging.getLogger("techscan.scheduler").exception("Scheduled run failed")` and the loop continues.
  - `cli.py`: `app = typer.Typer(no_args_is_help=True)`; commands and outputs exactly as in `interfaces.md#cli`. Each command builds `settings = get_settings()`, an engine from `settings.db_url`, and calls `init_db`. `create-user` prompts with `typer.prompt("Password", hide_input=True, confirmation_prompt=True)` when `--password` is missing, and prints `Created {role} {username}`. `ValueError` → `typer.echo(f"Error: {exc}", err=True)` and `raise typer.Exit(1)`. `run` prints `Run {id} {status}`, then `key: value` lines for the stats in sorted key order (`errors` printed as one `error: <text>` line each), and exits 1 when the status is `failed` (after printing `error: <last line of the traceback>`). `queue-rebuild` calls `build_queue(session, week_start_for(utcnow(), settings.timezone), settings.queue_size, random.Random(), replace_pending=True)`. `sources-check` builds a `Fetcher` (robots checked), fetches each enabled source in id order, parses with `feedparser`, prints `OK   {n} entries  {name}` or `FAIL {error}  {name}`, and closes the fetcher. `serve` sets `settings.static_dir` to `Path(__file__).resolve().parents[3] / "frontend" / "dist"` when it is None, builds `create_app(settings)`, starts `PipelineScheduler` with a session factory on the same database unless `--no-scheduler`, then `uvicorn.run(app, host=host, port=port)`.
- steps:
  1. Write `scheduler.py` and `cli.py`.
  2. Write `backend/tests/test_scheduler.py` and `backend/tests/test_cli.py`.
- test_cases:
  - "test_is_due": None → True; 23 h ago with 24 → False; 24 h ago → True.
  - "test_scheduler_runs_when_due_and_stops": `first_delay_s=0`, `check_minutes=0.001`, a fake run function that records calls and inserts a `success` run finished now; after the first call (wait up to 2 s), `stop()` and `join(timeout=2)`; the fake ran exactly once and the thread is not alive.
  - "test_cli_init_seed_user": `CliRunner` with env `TECHSCAN_DATA_DIR=<tmp>`: `init-db` prints `Database ready: sqlite:///<tmp>/techscan.db`; `seed` prints `Seeded 28 sources and 30 queries`; `create-user kyle --role reviewer --password longenough1` prints `Created reviewer kyle`; repeating it exits 1 with `Error: User kyle already exists`.
  - "test_cli_queue_rebuild": with one scored, unlabelled initiative (priority 4.0, suggested `file`) inserted into `<tmp>/techscan.db`, `queue-rebuild` prints `Queued 1 items for week of <YYYY-MM-DD>`.
- verify:
  1. `cd backend && uv run pytest tests/test_scheduler.py tests/test_cli.py` → expect: exit 0, `4 passed`
  2. `cd backend && uv run pytest` → expect: exit 0, every test passes
  3. `cd backend && uv run ruff check . && uv run ruff format --check . && uv run pyright` → expect: exit 0, `0 errors`
  4. `cd backend && TECHSCAN_DATA_DIR=$(mktemp -d) uv run techscan --help` → expect: exit 0, lists `init-db`, `seed`, `create-user`, `sources-check`, `run`, `queue-rebuild`, `serve`
- gate:
  1. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-gate uv run techscan init-db && TECHSCAN_DATA_DIR=/tmp/techscan-gate uv run techscan seed && TECHSCAN_DATA_DIR=/tmp/techscan-gate uv run techscan sources-check` → expect: at least 24 of 28 lines start with `OK`
  2. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-gate TECHSCAN_MAX_FETCH_PER_RUN=60 TECHSCAN_MAX_LLM_DOCS_PER_RUN=40 uv run techscan run` → expect: `Run 1 success`, `extracted:` above 0, `initiatives_new:` above 0, `queued:` above 0, `llm_input_tokens:` above 0
  3. Manual: `sqlite3 /tmp/techscan-gate/techscan.db "select name, country, stage, priority, suggested_label from initiatives order by priority desc limit 15"`. Read the rows: names are real programmes, countries plausible, top priorities are on-topic for the three pillars. Open 3 `extractions.data` rows and confirm each kept quote appears in its `documents.text`. Note any threshold or prompt problem for the user; do not tune constants in this plan.
- out_of_scope: Alembic; systemd or cron units; `pipeline.py` (T17).

### T18: Scaffold the dashboard with Vite, React and SGDS
- depends_on: []
- executor: worker
- files: `frontend/package*.json` (new), `frontend/index.html` (new), `frontend/tsconfig.json` (new), `frontend/vite.config.ts` (new), `frontend/src/main.tsx` (new), `frontend/src/App.tsx` (new), `frontend/src/styles.css` (new), `frontend/src/test/*` (new)
- read_first: `docs/scanner-mvp/references/sgds.md`
- context:
  - `frontend/package.json`, verbatim:
    ```json
    {
      "name": "techscan-dashboard",
      "private": true,
      "version": "0.1.0",
      "type": "module",
      "scripts": {
        "dev": "vite",
        "build": "tsc --noEmit -p tsconfig.json && vite build",
        "typecheck": "tsc --noEmit -p tsconfig.json",
        "lint": "oxlint src",
        "test": "vitest run"
      },
      "dependencies": {
        "@govtechsg/sgds-web-component": "3.34.0",
        "@tanstack/react-query": "^5.108.9",
        "react": "^19.3.1",
        "react-dom": "^19.3.1",
        "react-router-dom": "^7.18.8"
      },
      "devDependencies": {
        "@testing-library/jest-dom": "^8.0.0",
        "@testing-library/react": "^16.3.3",
        "@testing-library/user-event": "^14.6.15",
        "@types/node": "^26.6.12",
        "@types/react": "^19.3.4",
        "@types/react-dom": "^19.3.0",
        "@vitejs/plugin-react": "^6.4.0",
        "jsdom": "^31.3.0",
        "oxlint": "^1.99.0",
        "typescript": "~7.1.2",
        "vite": "^8.4.5",
        "vitest": "^5.1.2"
      }
    }
    ```
  - `frontend/tsconfig.json`, verbatim:
    ```json
    {
      "compilerOptions": {
        "target": "ES2022",
        "lib": ["ES2022", "DOM", "DOM.Iterable"],
        "module": "ESNext",
        "moduleResolution": "bundler",
        "jsx": "react-jsx",
        "strict": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "skipLibCheck": true,
        "isolatedModules": true,
        "noEmit": true,
        "types": ["vite/client", "@testing-library/jest-dom"]
      },
      "include": ["src", "vite.config.ts"]
    }
    ```
  - `frontend/vite.config.ts`, verbatim:
    ```ts
    /// <reference types="vitest/config" />
    import { defineConfig } from "vite";
    import react from "@vitejs/plugin-react";

    export default defineConfig({
      plugins: [react()],
      server: { proxy: { "/api": "http://127.0.0.1:8000" } },
      build: { chunkSizeWarningLimit: 1500 },
      test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], css: false },
    });
    ```
  - `frontend/src/test/setup.ts`, verbatim:
    ```ts
    import "@testing-library/jest-dom/vitest";
    import { cleanup } from "@testing-library/react";
    import { afterEach } from "vitest";

    afterEach(() => cleanup());
    ```
  - `frontend/src/main.tsx` imports, in order: `@govtechsg/sgds-web-component/themes/day.css`, `@govtechsg/sgds-web-component/css/fouc.css`, `./styles.css`, then renders `<StrictMode><App /></StrictMode>` into `#root`.
  - `frontend/index.html`: `<html lang="en">`, `<meta charset="UTF-8">`, viewport meta, `<title>Tech Scan</title>`, `<div id="root"></div>`, `<script type="module" src="/src/main.tsx"></script>`.
  - `frontend/src/App.tsx` for now: `export default function App()` renders `<main className="ts-container"><h1 className="ts-page-title">Tech Scan</h1><SgdsButton>Get started</SgdsButton></main>` (T19 replaces it).
  - `frontend/src/styles.css` defines, using only SGDS tokens from `references/sgds.md#tokens-for-the-app's-own-css`: `body` (font `--sgds-font-family-body`, background `--sgds-bg-default`, colour `--sgds-color-default`, margin 0); `.ts-container` (max-width 1280px, centred, padding `--sgds-gap-lg`); `.ts-page-title` (font `--sgds-font-family-heading`, 2rem, margin-block-end `--sgds-gap-md`); `.ts-muted` (`--sgds-color-subtle`); `.ts-section` (margin-block `--sgds-gap-lg`); `.ts-cards` (CSS grid, `repeat(auto-fit, minmax(180px, 1fr))`, gap `--sgds-gap-md`); `.ts-field` (label stacked over control); `.ts-input`, `.ts-select`, `.ts-textarea` (border `--sgds-border-color-default`, radius `--sgds-border-radius-md`, padding 8px 12px, min-height 44px); `.ts-table` (full width, collapsed borders, header weight 600, row borders `--sgds-border-color-muted`, `font-variant-numeric: tabular-nums`); `.ts-button-primary` (native button styled with `--sgds-primary-surface-default` background, `--sgds-color-fixed-light` text, radius, min-height 44px); `.ts-chip` (inline-block, small padding, radius, border `--sgds-border-color-muted`); `.visually-hidden` (the standard clip pattern); `:root` variables `--ts-pillar-a: var(--sgds-primary-color-default)`, `--ts-pillar-b: var(--sgds-cyan-600)`, `--ts-pillar-c: var(--sgds-purple-600)`; `:focus-visible` outline 2px `--sgds-primary-color-default`; `.ts-skip-link` (visible only on focus).
  - `frontend/src/test/smoke.test.tsx`: renders `<App />`, expects the heading `Tech Scan` and the text `Get started`.
- steps:
  1. Create the files above.
  2. Run `cd frontend && npm install` to create `package-lock.json`.
- test_cases:
  - "renders the app title": `Tech Scan` heading and `Get started` button text are in the document.
- verify:
  1. `cd frontend && npm ci && npm run typecheck` → expect: exit 0, no output from tsc
  2. `cd frontend && npm run lint` → expect: exit 0
  3. `cd frontend && npm test` → expect: exit 0, `Tests  1 passed (1)`
  4. `cd frontend && npm run build` → expect: exit 0, `built in`, and `frontend/dist/index.html` exists
- out_of_scope: routing, API client, pages (T19 onwards); importing `css/sgds.css` or `css/utility.css`.

### T19: Add the API client, auth provider and test utilities
- depends_on: [T18]
- executor: worker
- spec: outcome
- files: `frontend/src/api/types.ts` (new), `frontend/src/api/client.ts` (new), `frontend/src/auth.tsx` (new), `frontend/src/test/utils.tsx` (new), `frontend/src/test/setup.ts`, `frontend/src/test/client.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#frontend-api-client`, `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/interfaces.md#taxonomy`
- context:
  - Outcome: the dashboard has typed API access, an auth context with sign-in and sign-out, a route guard, and the test helpers every page test uses.
  - `api/types.ts`: every type in `interfaces.md#http-api`, exported with the same names. `api/client.ts`: `ApiError`, `LibraryParams`, `api` exactly as in `interfaces.md#frontend-api-client`. Query strings put keys in the order `q, pillar, country, stage, tech, label, sort, page, page_size` and skip `undefined` and `""`.
  - `auth.tsx` as in `interfaces.md#frontend-shared-modules`. `AuthProvider` uses `useQuery({ queryKey: ["me"], queryFn: api.me, retry: false })`; an `ApiError` with status 401 means `user = null`; `loading` is the query's `isPending`. `signIn` calls `api.login` and sets `["me"]` data to the result; `signOut` calls `api.logout`, then `queryClient.clear()` and sets `["me"]` to null. `RequireAuth` shows `<SgdsSpinner label="Loading" />` while loading, and when there is no user renders `<Navigate to={"/login?next=" + encodeURIComponent(pathname + search)} replace />`.
  - `test/utils.tsx` exactly as in `interfaces.md#frontend-shared-modules`, with `fixtures.meta` built from every list in `interfaces.md#taxonomy`. `mockApi` stubs `fetch` with `vi.stubGlobal("fetch", ...)`.
  - Add `afterEach(() => vi.unstubAllGlobals())` to `test/setup.ts` (keep its existing lines).
  - SGDS React components come from `@govtechsg/sgds-web-component/react`.
- steps:
  1. Write `api/types.ts`, `api/client.ts`, `auth.tsx`.
  2. Write `test/utils.tsx`, update `test/setup.ts`, write `test/client.test.tsx`.
- test_cases:
  - "builds query strings without empty params": `api.initiatives({ q: "", pillar: "A", page: 2 })` requests `/api/initiatives?pillar=A&page=2`.
  - "throws ApiError with the detail": 403 `{"detail": "Reviewer role required"}` → `ApiError` with `status === 403` and that message.
  - "resolves 204 to undefined": `api.logout()` resolves to `undefined`.
  - "auth reports no user on 401": a test component inside `renderWithProviders` that prints `useAuth().user?.username ?? "nobody"` shows `nobody` when `GET /api/auth/me` returns 401.
  - "signIn stores the user": calling `signIn("kyle", "pw")` from that component (button click) posts `{"username":"kyle","password":"pw"}` to `/api/auth/login` and then shows `kyle`.
- verify:
  1. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  2. `cd frontend && npx vitest run src/test/client.test.tsx` → expect: exit 0, `Tests  5 passed (5)`
  3. `cd frontend && npm run build` → expect: exit 0
- out_of_scope: routes, shell and pages (T26); `App.tsx`.

### T26: Add sign-in, routing and the app shell
- depends_on: [T19]
- executor: worker
- spec: outcome
- files: `frontend/src/components/common.tsx` (new), `frontend/src/components/AppShell.tsx` (new), `frontend/src/pages/*.tsx` (new), `frontend/src/App.tsx`, `frontend/src/test/shell.test.tsx` (new), `frontend/src/test/smoke.test.tsx`
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/scanner-mvp/interfaces.md#frontend-api-client`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/design.md#api-and-dashboard`
- context:
  - Outcome: signing in, protected routes, the navigation shell and the shared display helpers work; each page is a placeholder that T20–T23 replace.
  - T19 provides (import, don't redefine): `api`, `ApiError` from `../api/client`; types from `../api/types`; `AuthProvider`, `useAuth`, `RequireAuth` from `../auth`; `mockApi`, `json`, `renderWithProviders`, `fixtures` from `./utils`. Contracts in `interfaces.md#frontend-shared-modules`.
  - `components/common.tsx`: every export listed under `common.tsx` in `interfaces.md#frontend-shared-modules`. `formatDate` uses `new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" })`; a bare `YYYY-MM-DD` is read as that calendar date. `countryName`: `null` → `Unknown country`, `INT` → `International`, `EU` → `European Union`; otherwise `new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code` inside `try`, returning `code` if it throws. `useMeta` is `useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: Infinity })`.
  - `App.tsx` exports `AppRoutes()`: `/login` → `LoginPage`; a layout route wrapped in `RequireAuth` rendering `AppShell` with children `/` → `OverviewPage`, `/review` → `ReviewPage`, `/library` → `LibraryPage`, `/initiatives/:id` → `InitiativePage`; anything else → `<Navigate to="/" replace />`. The default export `App` wraps `AppRoutes` in `QueryClientProvider` (one `new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })`), `BrowserRouter` and `AuthProvider`.
  - `pages/LoginPage.tsx`: heading `Sign in to Tech Scan`; a native `<form>` with labelled inputs `Username` (autocomplete `username`) and `Password` (type `password`, autocomplete `current-password`), and a native `<button type="submit" className="ts-button-primary">Sign in</button>`. On 401 show `<SgdsAlert variant="danger" show>Invalid username or password</SgdsAlert>`; on other errors show the error message. On success navigate to `next` (when it starts with `/`) or `/`. A signed-in user visiting `/login` is redirected to `/`.
  - Placeholder pages `pages/OverviewPage.tsx`, `ReviewPage.tsx`, `LibraryPage.tsx`, `InitiativePage.tsx`, each a default export rendering `<h1 className="ts-page-title">Overview</h1>` (and `Review`, `Library`, `Initiative`).
  - `components/AppShell.tsx`: a skip link `Skip to content` (`href="#main"`, class `ts-skip-link`); `<SgdsMainnav brandHref="/" expand="lg">` with `<span slot="brand">Tech Scan</span>`; `SgdsMainnavItem`s wrapping React Router `<Link>`s `Overview` (`/`), `Review` (`/review`, text `Review (n)` where n = `total - done` from `useQuery({ queryKey: ["queue"], queryFn: api.queue })`, plain `Review` while loading) and `Library` (`/library`, also active on `/initiatives/...`), with `active` on the current section; in a `<div slot="end">`: the username, the role in muted text, and `<SgdsButton variant="ghost" onClick={signOut}>Sign out</SgdsButton>`. Then `<main id="main" className="ts-container"><Outlet /></main>`.
  - Delete `test/smoke.test.tsx` (it tested the T18 placeholder `App`).
  - `signIn` rejects with the `ApiError` from `api.login` (status 401 on a wrong password). The shell shows the role as stored (`reviewer`, `viewer`). `ErrorState` shows `error.message` for an `Error`, else `Something went wrong`.
- steps:
  1. Write `components/common.tsx`, `components/AppShell.tsx`, the five pages, and the new `App.tsx`.
  2. Delete `test/smoke.test.tsx`; write `test/shell.test.tsx`.
- test_cases:
  - "redirects to login when signed out": `GET /api/auth/me` 401, `renderWithProviders(<AppRoutes />, { route: "/library" })` → heading `Sign in to Tech Scan`.
  - "signs in and returns to the requested page": route `/login?next=%2Flibrary`, login 200 → heading `Library`.
  - "shows an error for a wrong password": login 401 → `Invalid username or password`.
  - "shows navigation and the user": me 200, queue with total 3 and done 1 → links `Overview`, `Review (2)`, `Library`, and text `kyle`.
  - "signs out": clicking `Sign out` calls `POST /api/auth/logout` and shows the sign-in page.
  - "formats countries, dates and percents": `countryName("GB") === "United Kingdom"`, `countryName("INT") === "International"`, `formatDate("2026-12-21T03:00:00Z") === "21 Dec 2026"`, `formatDate("2026-12-21") === "21 Dec 2026"`, `formatPercent(0.72) === "72%"`.
- verify:
  1. `cd frontend && npm run typecheck && npm run lint` → expect: exit 0
  2. `cd frontend && npx vitest run src/test/shell.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  3. `cd frontend && npm test && npm run build` → expect: exit 0
- out_of_scope: real page content (T20–T23); dark theme; mobile bottom navigation.

### T20: Build the Overview page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/OverviewPage.tsx`, `frontend/src/pages/OverviewPage.css` (new), `frontend/src/components/PillarTrend.tsx` (new), `frontend/src/test/overview.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.4 "Overview (desktop)"
- context:
  - Outcome: `/` shows this week's KPIs, top picks, updates on tracked items and a 12-week trend per pillar, filterable by pillar through the URL.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, types from `../api/types`; `PillarBadges`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState` from `../components/common`; test helpers `mockApi`, `json`, `renderWithProviders`, `fixtures` from `./utils`.
  - Data: `useQuery({ queryKey: ["overview", pillar ?? "all"], queryFn: () => api.overview(pillar) })`; `pillar` from the URL search param `pillar`.
  - Layout and text, verbatim:
    - Heading `Overview`, then `Week of {formatDate(week_start)}`.
    - A native `<select>` labelled `Pillar` with options `All pillars` (empty value), `A · Families and society`, `B · Social service professionals`, `C · Ecosystem`; changing it sets or removes `?pillar=`.
    - While loading show `LoadingState`; on error `ErrorState`.
    - KPI cards (`SgdsCard` in a `.ts-cards` grid); each whole card sits inside one `Link`, with the title and value as text: `New this week` → `/library?sort=recent`; `Updates` → `/library?sort=recent`; `To review` with `~{review_minutes_left} min` → `/review`; `Shortlisted` → `/library?label=shortlist`; `Last scan` showing `formatDate(finished_at)`, or `Running` when `status === "running"`, or `No scans yet` when `last_run` is null → no link.
    - When `last_run.status === "failed"`: `<SgdsAlert variant="warning" show>The last scan failed. Check the server log.</SgdsAlert>`.
    - Section `Top picks this week`: an ordered list; each item links to `/initiatives/{id}` with the name, then `countryName(country)`, `PillarBadges`, the stage name and `Priority {p.toFixed(1)}`. Empty: `No new initiatives this week yet.`
    - Section `Updates on tracked items`: `{name}: {from stage name} → {to stage name}` and the date, each linking to the initiative. Empty: `No stage changes on tracked initiatives this week.`
    - Section `New by pillar (12 weeks)`: `<PillarTrend weeks={new_by_pillar} />`.
  - `PillarTrend({ weeks }: { weeks: Overview["new_by_pillar"] })`: one row per pillar with the label (`A`, `B`, `C`) and an inline `<svg role="img">` of 12 bars scaled to the largest count across all pillars (minimum bar height 1px so zeros show), `aria-label` `Pillar A new initiatives per week: 0, 1, 3, …` (all 12 numbers, comma-separated). Bar colour is `var(--ts-pillar-a)`, `var(--ts-pillar-b)` or `var(--ts-pillar-c)`.
- steps:
  1. Write `components/PillarTrend.tsx`.
  2. Write `pages/OverviewPage.tsx` and `pages/OverviewPage.css`.
  3. Write `test/overview.test.tsx`.
- test_cases:
  - "shows KPIs and top picks": a full overview → `New this week`, its number, `~5 min`, top pick names linking to `/initiatives/<id>`.
  - "filters by pillar": choosing `C · Ecosystem` requests `/api/overview?pillar=C`.
  - "reads the pillar from the URL": route `/?pillar=B` requests `/api/overview?pillar=B` and the select shows B.
  - "shows empty states": no picks, no updates, `last_run: null` → both empty messages and `No scans yet`.
  - "warns when the last scan failed": `last_run.status = "failed"` → the warning text.
  - "renders an accessible trend": the `img` named `Pillar A new initiatives per week: …` lists 12 numbers.
- verify:
  1. `cd frontend && npx vitest run src/test/overview.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: charts libraries; other pages.

### T21: Build the keyboard-driven Review page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/ReviewPage.tsx`, `frontend/src/pages/ReviewPage.css` (new), `frontend/src/pages/review/*` (new), `frontend/src/test/review.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/design.md#review-screen-behaviour`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.4 "Review (desktop, split view)"
- context:
  - Outcome: `/review` shows this week's queue in a split view; the reviewer labels each item with one or two key presses, can undo, and sees progress; viewers get a read-only view.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `ApiError`, types; `useAuth` from `../auth`; `PillarBadges`, `ScoreSummary`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState` from `../components/common`; test helpers from `./utils`.
  - Data: `useQuery(["queue"], api.queue)`; the selected item's detail with `useQuery(["initiative", id], () => api.initiative(id))`. After a label or undo succeeds, invalidate `["queue"]`, `["overview"]` and `["initiative", id]`.
  - Left panel: `Queue {done} / {total}` with `<SgdsProgressBar value={total ? Math.round(done / total * 100) : 0} ariaLabel="Review progress" />` and `~{minutes_left} min left`; a list of items (button per item, `aria-current="true"` on the selected one) showing position, name, pillar codes, and a done marker (`SgdsStatusDot tone="success"` plus visually hidden text `Done`).
  - Right panel for the selected item: name (h2); `countryName · implementing_org · stage name`; `PillarBadges` and tech-type chips; `ScoreSummary`; risk level when present (`Risk: Medium`, first letter capitalised); summary; `Evidence ({n})` with up to 3 quotes from the detail's evidence (field name in bold, quote in `<blockquote>`, link to the source URL opening in a new tab); a timeline line (`First seen {date}`, then `{from} → {to} {date}` for stage changes); `Suggested: {label name} ({formatPercent(suggested_confidence)}) — {reason}`; a native `<textarea>` labelled `Note (optional)`; label buttons `SgdsButton` for the five labels, text `{key} {name}` (for example `4 Shortlist`), the suggested one `variant="primary"`, others `variant="outline"`; and `SgdsButton variant="ghost"` `Undo`.
  - Behaviour: exactly the table and bullets in `design.md#review-screen-behaviour`. The keydown listener is on `document`; ignore events whose target is an `input`, `select` or `textarea`, or that have `altKey`. Selection starts on the first pending item. After saving, select the next pending item after the current position, else the first pending item; when none remain show `All done for this week.` Reason row text: `Why not {suggested label name}?` followed by buttons `1 Off topic` … `7 Other` (order of `meta.reason_codes`) and the hint `Enter or Esc to skip`. The label request body is `{ label, reason_code: <code or null>, note: <textarea value or null when empty> }`. Undo works on a stack of initiative ids labelled on this screen; after undo, select that item. `j`/`k` move over all items, done ones included. `Enter` does nothing when `suggested_label` is null. Stage names in the timeline come from `nameFor(meta.stages, code)`.
  - Viewer (`!isReviewer`): no label buttons, no reason row, no note field; show `View only: reviewers label items.`; `j`/`k` still navigate.
  - Empty queue: `Nothing to review this week. New items arrive after the next scan.`
  - Errors from label or undo show `ErrorState` above the buttons and keep the selection.
- steps:
  1. Write the components under `pages/review/` (for example `QueueList.tsx`, `ItemDetail.tsx`, `LabelBar.tsx`, `useReviewKeys.ts`) and `pages/ReviewPage.tsx` with `pages/ReviewPage.css`.
  2. Write `test/review.test.tsx` with `mockApi` routes for `GET /api/auth/me`, `GET /api/meta`, `GET /api/review/queue`, `GET /api/initiatives/<id>`, `POST`/`DELETE /api/initiatives/<id>/label`.
- test_cases:
  - "shows progress and the first pending item": a queue of 3 with item 1 done → `Queue 1 / 3`, `~3 min left`, the detail of item 2 with its quote.
  - "Enter accepts the suggestion": POST body `{"label":"shortlist","reason_code":null,"note":null}` for the selected item; selection moves to item 3.
  - "a matching number key saves at once": suggested `file`, pressing `2` posts `file` with no reason row.
  - "a different label asks for a reason": suggested `shortlist`, `1` shows `Why not Shortlist?`; `5` posts `{"label":"not_relevant","reason_code":"poor_fit_sg","note":null}`.
  - "Escape saves without a reason": `1` then `Escape` posts `reason_code: null`.
  - "the note is sent": typing `check PDPA` in the note (typing `j` inside it does not move the selection), then clicking the `4 Shortlist` button, posts `{"label":"shortlist","reason_code":null,"note":"check PDPA"}`.
  - "j and k move the selection": `j` selects the next item and fetches its detail, `k` goes back.
  - "u undoes the last label": after `Enter`, pressing `u` sends `DELETE /api/initiatives/<id>/label` and selects that item again.
  - "viewers see a read-only view": me = viewer → `View only: reviewers label items.` and no `4 Shortlist` button; `Enter` sends nothing.
  - "empty queue": `Nothing to review this week. New items arrive after the next scan.`
- verify:
  1. `cd frontend && npx vitest run src/test/review.test.tsx` → expect: exit 0, `Tests  10 passed (10)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: editing fields; mobile card layout; labelling outside this page.

### T22: Build the Library page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/LibraryPage.tsx`, `frontend/src/pages/LibraryPage.css` (new), `frontend/src/test/library.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`
- context:
  - Outcome: `/library` lists every initiative in a sortable, filterable, paged table whose state lives in the URL, so any view can be bookmarked or shared.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `LibraryParams`, types; `PillarBadges`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState`; test helpers.
  - URL params: `q`, `pillar`, `country`, `stage`, `tech`, `label`, `sort` (default `priority`), `page` (default 1). The request is `api.initiatives({ ...filters, sort, page, page_size: 25 })` with query key `["initiatives", params]`.
  - Filters (native controls with visible labels): `Search` text input (updates `q` 300 ms after typing stops); selects `Pillar`, `Country` (from `meta.countries`, shown with `countryName`), `Stage`, `Technology`, `Label` (`All`, `Unlabelled` = `unlabelled`, then the five labels), `Sort by` (`Priority`, `Newest`, `Name`). Option text comes from `meta` names (`nameFor`); each select starts with an `All` option (empty value) except `Sort by`. Changing any filter, including the search text, removes `page`.
  - Table (`<table className="ts-table">` with caption `Initiatives` as visually hidden): columns `Name` (link to `/initiatives/{id}`), `Country`, `Pillars` (`PillarBadges`), `Stage`, `Priority` (one decimal, `—` when null), `Label` (label name, or `Suggested: {name}` in muted text when unlabelled, or `—`), `First seen` (`formatDate`).
  - Under the table: `Showing {from}–{to} of {total}` and `SgdsButton variant="outline"` `Previous` / `Next`, disabled at the ends.
  - Empty result: `No initiatives match these filters.` and a `Clear filters` button that resets the URL to `/library`.
- steps:
  1. Write `pages/LibraryPage.tsx` and `pages/LibraryPage.css`.
  2. Write `test/library.test.tsx`.
- test_cases:
  - "renders rows": two summaries → names link to their pages, `United Kingdom`, `Priority`-column values `4.3` and `—`, `Suggested: Shortlist` for the unlabelled row.
  - "reads filters from the URL": route `/library?pillar=B&sort=recent` → the request URL contains `pillar=B`, `sort=recent`, `page=1`, `page_size=25`, and the selects show those values.
  - "search updates the URL after typing stops": typing `care` leads (within 1 s) to a request with `q=care`.
  - "changing a filter resets the page": from `?page=3`, choosing a stage requests `page=1`.
  - "paginates": total 60 on page 1 → `Showing 1–25 of 60`; clicking `Next` requests `page=2`; `Previous` is disabled on page 1.
  - "empty state clears filters": no items → `No initiatives match these filters.`; clicking `Clear filters` requests the list with no filters.
- verify:
  1. `cd frontend && npx vitest run src/test/library.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: saved views; bulk actions; CSV export.

### T23: Build the Initiative detail page
- depends_on: [T26]
- executor: worker
- spec: outcome
- files: `frontend/src/pages/InitiativePage.tsx`, `frontend/src/pages/InitiativePage.css` (new), `frontend/src/test/initiative.test.tsx` (new)
- read_first: `docs/scanner-mvp/interfaces.md#frontend-shared-modules`, `docs/scanner-mvp/references/sgds.md`, `docs/scanner-mvp/interfaces.md#http-api`, `docs/design.md` §6.5 "UX principles"
- context:
  - Outcome: `/initiatives/:id` shows one initiative in full: what it is, every score with its reason, the transferability checklist, risks, the evidence with quotes and snapshot links, the timeline and the label history.
  - From T19 and T26 (import, don't redefine; contracts in `interfaces.md#frontend-shared-modules`): `api`, `ApiError`, types; `PillarBadges`, `ScoreSummary`, `countryName`, `formatDate`, `nameFor`, `useMeta`, `LoadingState`, `ErrorState`; test helpers (`renderWithProviders(<InitiativePage />, { route: "/initiatives/7", path: "/initiatives/:id" })`).
  - Data: `useQuery({ queryKey: ["initiative", id], queryFn: () => api.initiative(id) })`.
  - Sections and text, verbatim, skipping any section or row whose data is empty:
    - Header: name (h1); `{countryName} · {implementing_org} · {stage name}`; `PillarBadges`; chips for areas, professional tasks, ecosystem mechanisms and tech types (names from meta).
    - When `label` is null: `Machine-written summary, not yet confirmed by a reviewer.` and `Suggested: {label name} ({formatPercent(suggested_confidence)}) — {reason}`. When set: `Label: {label name}`.
    - `Summary`: the summary; `Problem addressed`; `Who it serves` (target_population).
    - `Scores`: a table with columns `Component`, `Score`, `Reason`; rows `Relevance`, `Novelty`, `Evidence`, `Maturity`, `Transferability`, then `Priority` (one decimal, reason `Weighted sum of the five scores`); a missing score shows `—`.
    - `Transferability checklist`: rows of checklist item name (from `meta.checklist_items`), answer (`Yes`, `Partly`, `No`, `Unknown`), note.
    - `Risk`: `Level: {risk level with first letter capitalised}`, the reasons as a list, and the risk tags.
    - `Details`: a `<dl>` with `Started` (raw string), `Scale`, `Funding`, `Outcomes claimed`, `Evidence level` (meta name), `Partners`, `Vendors`, `Funders` (lists joined with `, `); rows with no value are left out.
    - `Evidence ({evidence.length})`: per item, the title linking to `url` (`target="_blank" rel="noopener noreferrer"`), `source_name`, `Published {date}` when `published_at` is set, else `Fetched {date}` (nothing when both are null), each quote with its field name (`Stage`, `Funding`, … from this fixed map, falling back to the raw key: `initiative_name` Name, `country` Country, `implementing_org` Organisation, `stage` Stage, `start_date` Started, `scale` Scale, `funding` Funding, `outcomes_claimed` Outcomes claimed, `evidence_level` Evidence level) in a `<blockquote>`, and `View snapshot` linking to `/api/documents/{document_id}/snapshot` (new tab) when `has_snapshot`.
    - `Timeline`: `First seen`, `Stage: {from} → {to}`, `New evidence`, each with its date.
    - `Label history`: `{label name} by {username} on {date}`, then the reason name and note when present.
  - 404 (`ApiError` status 404): `Initiative not found.` and a link `Back to Library` to `/library`. Other errors: `ErrorState`. While loading: `LoadingState`.
- steps:
  1. Write `pages/InitiativePage.tsx` and `pages/InitiativePage.css`.
  2. Write `test/initiative.test.tsx`.
- test_cases:
  - "renders the header and scores": the name heading, `United Kingdom · Leeds City Council · Pilot`, and a `Relevance` row with its score and reason.
  - "shows evidence quotes and the snapshot link": a quote inside a blockquote labelled `Stage`; `View snapshot` links to `/api/documents/11/snapshot`.
  - "marks machine-written text when unlabelled": label null → the machine-written note and `Suggested: Shortlist (72%)`; label set → `Label: File` and no note.
  - "renders the timeline and label history": `Stage: Pilot → Scaled` and `Shortlist by kyle on 21 Dec 2026`.
  - "hides empty sections": no checklist and no risk → no `Transferability checklist` or `Risk` heading.
  - "shows not found": 404 → `Initiative not found.` and a `Back to Library` link.
- verify:
  1. `cd frontend && npx vitest run src/test/initiative.test.tsx` → expect: exit 0, `Tests  6 passed (6)`
  2. `cd frontend && npm run typecheck && npm run lint && npm run build` → expect: exit 0
- out_of_scope: labelling or editing from this page; related initiatives.

## End-to-end verification

Run in the integration worktree on `feature/scanner-mvp` once every task is merged. Every step must pass before the feature is reported done.

Branch-wide checks:
1. `cd backend && uv sync` → expect: exit 0
2. `cd frontend && npm ci && npm run build` → expect: exit 0, `frontend/dist/index.html` exists
3. `cd backend && uv run pyright` and `cd frontend && npm run typecheck` → expect: `0 errors`; tsc exits 0
4. `cd backend && uv run ruff check . && uv run ruff format --check .` and `cd frontend && npm run lint` → expect: exit 0
5. `cd backend && uv run pytest` and `cd frontend && npm test` → expect: exit 0, no failures
6. `git log --format=%s main..feature/scanner-mvp` → expect: one `T<n>: <title>` line per task (26), nothing else except plan updates

Feature scenarios:
1. Offline pipeline to API: `cd backend && uv run pytest tests/test_pipeline.py -k offline_end_to_end -v` → expect: `PASSED`
2. CLI setup: `export TECHSCAN_DATA_DIR=$(mktemp -d) && cd backend && uv run techscan init-db && uv run techscan seed && uv run techscan create-user kyle --role reviewer --password e2e-password-1 && uv run techscan create-user ana --role viewer --password e2e-password-2` → expect: `Database ready: …`, `Seeded 28 sources and 30 queries`, `Created reviewer kyle`, `Created viewer ana`
3. Server and dashboard (same shell as 2): `uv run techscan serve --no-scheduler --port 8765 &` then, after 3 s:
   - `curl -s localhost:8765/ | grep -c 'id="root"'` → expect: `1`
   - `curl -s localhost:8765/library | grep -c 'id="root"'` → expect: `1` (client-side route)
   - `curl -s -o /dev/null -w '%{http_code}' localhost:8765/api/auth/me` → expect: `401`
   - `curl -s -c /tmp/ts.cookies -H 'Content-Type: application/json' -d '{"username":"kyle","password":"e2e-password-1"}' localhost:8765/api/auth/login` → expect: `{"id":1,"username":"kyle","role":"reviewer"}`
   - `curl -s -b /tmp/ts.cookies localhost:8765/api/review/queue` → expect: JSON with `"total":0`
   - `curl -s -b /tmp/ts.cookies localhost:8765/api/meta | grep -c '"code":"A"'` → expect: `1`
   - stop the server (`kill %1`).

Manual or service-dependent checks (orchestrator, after the T25 gate's live run in `/tmp/techscan-gate`):
1. `cd backend && TECHSCAN_DATA_DIR=/tmp/techscan-gate uv run techscan create-user kyle --role reviewer --password gate-password-1 && TECHSCAN_DATA_DIR=/tmp/techscan-gate uv run techscan serve --no-scheduler --port 8766`, then open `http://127.0.0.1:8766/` with the preview tools:
   - Sign in → Overview shows non-zero `New this week` and top picks.
   - Review → the first item's evidence quote is visible; pressing `Enter` labels it and moves on; `u` undoes it.
   - Library → filtering by pillar C and searching a word from a name both narrow the table; the URL holds the filters.
   - Open an initiative → scores with reasons, evidence quotes, `View snapshot` opens the stored page.
   - Narrow the window to phone width: navigation collapses and pages stay readable.
2. Report to the user: the number of initiatives found, 5 example top picks, the share of documents per status, and the LLM tokens used.

## Execution notes

- Live gates (T3, T25) cost DeepSeek tokens (cents) and download a 1 GB embedding model on first use into
  `~/.local/share/techscan/models`. Run them once; do not run them in parallel with each other.
- GDELT rate-limits by IP: never run two live pipeline runs at the same time.
- Frontend tasks (T18–T23, T26) do not depend on the backend; their tests mock `fetch`.
- `/tmp/techscan-gate` is scratch data for the gates and manual checks; delete it when the plan is done.
