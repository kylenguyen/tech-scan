# Interfaces

Contracts shared between tasks. If a task and this file disagree, this file wins. Python paths are relative to
`backend/src/techscan/`; TypeScript paths to `frontend/src/`.

## Layout

```
backend/
  pyproject.toml, uv.lock
  src/techscan/
    __init__.py
    config.py            Settings
    taxonomy.py          code lists and labels
    db.py                Base, engine, sessions, utcnow
    models.py            ORM models
    embed.py             Embedder, FastEmbedEmbedder, HashEmbedder, blob helpers
    llm.py               LLMClient, DeepSeekClient, FakeLLM, load_prompt
    prompts/             extract_v1.md, merge_v1.md, assess_v1.md
    fetch/http.py        Fetcher
    fetch/text.py        html_to_text, pdf_to_text, normalise_url, content_hash
    fetch/documents.py   fetch_pending
    discover/feeds.py    discover_feeds
    discover/search.py   gdelt_search, openalex_search, discover_queries
    seed/loader.py       load_seed; seed/sources.yaml, seed/queries.yaml
    extract/schema.py    Evidence, ExtractionOutput, QUOTED_FIELDS
    extract/quotecheck.py
    extract/prescreen.py
    extract/extractor.py extract_pending
    resolve.py           resolve_pending
    score.py             score_initiatives
    queue.py             week_start_for, build_queue
    pipeline.py          run_pipeline
    scheduler.py         is_due, PipelineScheduler
    auth.py              users, passwords, sessions
    api/app.py           create_app
    api/deps.py          get_db, current_user, require_reviewer
    api/schemas.py       response models, to_summary
    api/routes_auth.py, api/routes_read.py, api/routes_review.py
    cli.py               typer app `techscan`
  tests/
frontend/
  src/api/types.ts, src/api/client.ts, src/auth.tsx, src/components/*, src/pages/*, src/test/*
```

## Settings

`config.py`, complete:

```python
from pathlib import Path
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="TECHSCAN_", env_file=".env", extra="ignore")

    data_dir: Path = Path.home() / ".local" / "share" / "techscan"
    database_url: str | None = None
    deepseek_api_key: str = Field(default="", validation_alias=AliasChoices("DEEPSEEK_API_KEY", "TECHSCAN_DEEPSEEK_API_KEY"))
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-flash"
    llm_concurrency: int = 8
    embed_model: str = "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"
    user_agent: str = "TechScan/0.1 (personal research crawler)"
    request_timeout_s: float = 30.0
    per_domain_delay_s: float = 2.0
    max_fetch_per_run: int = 400
    max_llm_docs_per_run: int = 300
    max_items_per_source: int = 20
    run_interval_hours: int = 24
    timezone: str = "Asia/Singapore"
    queue_size: int = 35
    static_dir: Path | None = None
    session_days: int = 30
    cookie_secure: bool = False

    @property
    def db_url(self) -> str:
        return self.database_url or f"sqlite:///{self.data_dir / 'techscan.db'}"

    @property
    def snapshot_dir(self) -> Path:
        return self.data_dir / "snapshots"

    @property
    def model_cache_dir(self) -> Path:
        return self.data_dir / "models"


def get_settings() -> Settings:
    return Settings()
```

## Taxonomy

`taxonomy.py`. Each code list is a `dict[str, str]` of code → English label, in this order. Type aliases are
`Literal`s of the same codes.

```python
PILLARS = {"A": "Families and society", "B": "Social service professionals", "C": "Ecosystem"}
AREAS = {
    "marriage_parenting": "Marriage and parenting", "early_childhood": "Early childhood",
    "child_protection": "Child protection and family violence", "financial_assistance": "Financial assistance and resilience",
    "youth_at_risk": "Youth at risk and rehabilitation", "disability_inclusion": "Disability and inclusion",
    "seniors_caregivers": "Seniors and caregivers", "community_volunteering": "Community and volunteering",
}
PROFESSIONAL_TASKS = {
    "case_management": "Case management", "assessment_triage": "Assessment and triage",
    "documentation": "Documentation and note-taking", "decision_support": "Knowledge and decision support",
    "referral_coordination": "Referral and coordination", "training_simulation": "Training and simulation",
    "supervision_wellbeing": "Supervision and wellbeing", "workforce_planning": "Workforce planning",
}
ECOSYSTEM_MECHANISMS = {
    "grants_funds": "Grants and innovation funds", "challenge_prizes": "Challenge prizes",
    "accelerators": "Accelerators and incubators", "impact_investment": "Impact and venture investment",
    "outcomes_contracts": "Outcomes-based contracts", "innovation_procurement": "Innovation procurement",
    "regulatory_sandboxes": "Regulatory sandboxes", "data_standards": "Data sharing and standards",
    "partnerships": "Public-private and philanthropic partnerships", "talent_skills": "Talent and skills",
    "awareness_events": "Awareness, events and campaigns",
}
TECH_TYPES = {
    "genai": "GenAI / LLM assistants", "ai_agents": "AI agents", "predictive_analytics": "Predictive analytics",
    "eligibility_automation": "Eligibility and payment automation", "data_platforms": "Data sharing platforms",
    "digital_identity": "Digital identity and consent", "chatbots": "Chatbots", "mobile_apps": "Mobile apps",
    "iot_wearables": "IoT, sensors and wearables", "robotics": "Robotics", "ar_vr": "AR/VR",
    "geospatial": "Geospatial", "behavioural_nudges": "Behavioural nudges",
    "non_tech_enabler": "Non-tech enabler", "other": "Other",
}
STAGES = {"idea": "Idea", "announced": "Announced", "pilot": "Pilot", "scaled": "Scaled",
          "evaluated": "Evaluated", "discontinued": "Discontinued"}
EVIDENCE_LEVELS = {"none": "None", "anecdote": "Anecdote", "descriptive": "Descriptive",
                   "quasi_experimental": "Quasi-experimental", "rct": "RCT", "systematic_review": "Systematic review"}
RISKS = {"privacy": "Privacy", "bias": "Bias", "exclusion": "Exclusion", "over_automation": "Over-automation",
         "deskilling": "Deskilling", "security": "Security", "public_trust": "Public trust", "other": "Other"}
LABELS = {"not_relevant": "Not relevant", "file": "File", "known_in_sg": "Known / in SG",
          "shortlist": "Shortlist", "trial_candidate": "Trial candidate"}
LABEL_KEYS = {"not_relevant": "1", "file": "2", "known_in_sg": "3", "shortlist": "4", "trial_candidate": "5"}
REASON_CODES = {"off_topic": "Off topic", "not_initiative": "Not a real initiative", "already_in_sg": "Already in Singapore",
                "weak_evidence": "Weak evidence", "poor_fit_sg": "Poor fit for Singapore", "duplicate": "Duplicate",
                "other": "Other"}
RISK_LEVELS = {"low": "Low", "medium": "Medium", "high": "High"}
CHECKLIST_ITEMS = {"population_scale": "Population and scale fit", "legal_data": "Legal and data-governance fit",
                   "cultural_language": "Cultural and language fit", "cost_vendor": "Cost and vendor availability",
                   "pillar_fit": "Pillar-specific fit"}
CHECKLIST_ANSWERS = ("yes", "partly", "no", "unknown")
ROLES = ("reviewer", "viewer")
QUEUE_REASONS = ("top", "uncertain", "explore")
DOC_STATUSES = ("new", "fetched", "failed", "blocked_robots", "duplicate", "rejected",
                "extracted", "not_initiative", "extract_failed")

Pillar = Literal["A", "B", "C"]   # and likewise Area, ProfessionalTask, EcosystemMechanism, TechType,
                                  # Stage, EvidenceLevel, Risk, LabelCode, ReasonCode, RiskLevel, Role
```

## Database

`db.py`:

```python
class Base(DeclarativeBase): ...

def utcnow() -> datetime: ...          # naive UTC: datetime.now(UTC).replace(tzinfo=None)
def make_engine(url: str) -> Engine: ...
def make_session_factory(engine: Engine) -> sessionmaker[Session]: ...   # expire_on_commit=False
def init_db(engine: Engine) -> None: ...  # importlib.import_module("techscan.models"), then Base.metadata.create_all(engine)
```

`make_engine` rules: for `sqlite` URLs pass `connect_args={"check_same_thread": False}`; for
`sqlite:///:memory:` also `poolclass=StaticPool`; create the parent directory of a file database; on every
SQLite connection run `PRAGMA journal_mode=WAL` (file databases only), `PRAGMA foreign_keys=ON`,
`PRAGMA busy_timeout=5000`.

All datetimes are stored and compared as naive UTC (`utcnow()`). The API adds `Z` when serialising.

## Models

`models.py`, complete. JSON list columns default to `[]`, JSON dict columns to `{}` (use `default=list` /
`default=dict`).

```python
from datetime import date, datetime
from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from techscan.db import Base, utcnow


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(32), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class UserSession(Base):
    __tablename__ = "sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(String(1000), unique=True)
    kind: Mapped[str] = mapped_column(String(20), default="rss")
    country: Mapped[str] = mapped_column(String(3))
    language: Mapped[str] = mapped_column(String(5))
    tier: Mapped[int] = mapped_column(Integer)
    pillars: Mapped[list[str]] = mapped_column(JSON, default=list)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    etag: Mapped[str | None] = mapped_column(String(300))
    last_modified: Mapped[str | None] = mapped_column(String(100))
    last_polled_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Query(Base):
    __tablename__ = "queries"
    id: Mapped[int] = mapped_column(primary_key=True)
    text: Mapped[str] = mapped_column(String(500), unique=True)
    pillar: Mapped[str] = mapped_column(String(1))
    language: Mapped[str] = mapped_column(String(5))
    engines: Mapped[list[str]] = mapped_column(JSON, default=list)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime)


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(String(2000), unique=True)
    source_id: Mapped[int | None] = mapped_column(ForeignKey("sources.id"))
    query_id: Mapped[int | None] = mapped_column(ForeignKey("queries.id"))
    title: Mapped[str | None] = mapped_column(String(1000))
    published_at: Mapped[datetime | None] = mapped_column(DateTime)
    language: Mapped[str | None] = mapped_column(String(5))
    discovered_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)
    status_detail: Mapped[str | None] = mapped_column(Text)
    content_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    content_type: Mapped[str | None] = mapped_column(String(100))
    snapshot_path: Mapped[str | None] = mapped_column(String(300))
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime)
    text: Mapped[str | None] = mapped_column(Text)


class Initiative(Base):
    __tablename__ = "initiatives"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(500))
    country: Mapped[str | None] = mapped_column(String(3))
    implementing_org: Mapped[str | None] = mapped_column(String(500))
    summary: Mapped[str | None] = mapped_column(Text)
    problem_addressed: Mapped[str | None] = mapped_column(Text)
    target_population: Mapped[str | None] = mapped_column(Text)
    pillars: Mapped[list[str]] = mapped_column(JSON, default=list)
    areas: Mapped[list[str]] = mapped_column(JSON, default=list)
    professional_tasks: Mapped[list[str]] = mapped_column(JSON, default=list)
    ecosystem_mechanisms: Mapped[list[str]] = mapped_column(JSON, default=list)
    tech_types: Mapped[list[str]] = mapped_column(JSON, default=list)
    partners: Mapped[list[str]] = mapped_column(JSON, default=list)
    vendors: Mapped[list[str]] = mapped_column(JSON, default=list)
    funders: Mapped[list[str]] = mapped_column(JSON, default=list)
    risks: Mapped[list[str]] = mapped_column(JSON, default=list)
    stage: Mapped[str | None] = mapped_column(String(20))
    evidence_level: Mapped[str | None] = mapped_column(String(30))
    start_date: Mapped[str | None] = mapped_column(String(10))
    scale: Mapped[str | None] = mapped_column(Text)
    funding: Mapped[str | None] = mapped_column(Text)
    outcomes_claimed: Mapped[str | None] = mapped_column(Text)
    embedding: Mapped[bytes | None] = mapped_column(LargeBinary)
    scores: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)
    score_reasons: Mapped[dict[str, str]] = mapped_column(JSON, default=dict)
    checklist: Mapped[list[dict[str, str]]] = mapped_column(JSON, default=list)
    risk_level: Mapped[str | None] = mapped_column(String(10))
    risk_reasons: Mapped[list[str]] = mapped_column(JSON, default=list)
    priority: Mapped[float | None] = mapped_column(Float, index=True)
    suggested_label: Mapped[str | None] = mapped_column(String(20))
    suggested_confidence: Mapped[float | None] = mapped_column(Float)
    suggested_reason: Mapped[str | None] = mapped_column(Text)
    label: Mapped[str | None] = mapped_column(String(20), index=True)
    labelled_at: Mapped[datetime | None] = mapped_column(DateTime)
    needs_scoring: Mapped[bool] = mapped_column(Boolean, default=True)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Extraction(Base):
    __tablename__ = "extractions"
    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"), index=True)
    initiative_id: Mapped[int | None] = mapped_column(ForeignKey("initiatives.id"), index=True)
    data: Mapped[dict] = mapped_column(JSON)              # Evidence.model_dump() after the quote check
    dropped_fields: Mapped[list[str]] = mapped_column(JSON, default=list)
    model: Mapped[str] = mapped_column(String(100))
    prompt_version: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class InitiativeEvent(Base):
    __tablename__ = "initiative_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    initiative_id: Mapped[int] = mapped_column(ForeignKey("initiatives.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20))          # first_seen | stage_change | evidence_added
    from_stage: Mapped[str | None] = mapped_column(String(20))
    to_stage: Mapped[str | None] = mapped_column(String(20))
    document_id: Mapped[int | None] = mapped_column(ForeignKey("documents.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Label(Base):
    __tablename__ = "labels"
    id: Mapped[int] = mapped_column(primary_key=True)
    initiative_id: Mapped[int] = mapped_column(ForeignKey("initiatives.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    label: Mapped[str] = mapped_column(String(20))
    reason_code: Mapped[str | None] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(Text)
    suggested_label: Mapped[str | None] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class QueueItem(Base):
    __tablename__ = "queue_items"
    __table_args__ = (UniqueConstraint("week_start", "initiative_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    week_start: Mapped[date] = mapped_column(Date, index=True)
    initiative_id: Mapped[int] = mapped_column(ForeignKey("initiatives.id"))
    position: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(20))        # top | uncertain | explore
    status: Mapped[str] = mapped_column(String(10), default="pending")   # pending | done


class LlmCall(Base):
    __tablename__ = "llm_calls"
    id: Mapped[int] = mapped_column(primary_key=True)
    purpose: Mapped[str] = mapped_column(String(20))       # extract | merge | assess
    model: Mapped[str] = mapped_column(String(100))
    prompt_version: Mapped[str] = mapped_column(String(50))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    ok: Mapped[bool] = mapped_column(Boolean, default=True)
    error: Mapped[str | None] = mapped_column(Text)
    document_id: Mapped[int | None] = mapped_column(ForeignKey("documents.id"))
    initiative_id: Mapped[int | None] = mapped_column(ForeignKey("initiatives.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Run(Base):
    __tablename__ = "runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(10), default="running")   # running | success | failed
    stats: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text)
```

Filtering a JSON list column for one code uses the JSON text, which works on SQLite:
`cast(Initiative.pillars, String).like('%"A"%')` (import `cast`, `String` from `sqlalchemy`).

## Test fixtures

`backend/tests/conftest.py` provides:

```python
@pytest.fixture
def engine() -> Engine            # make_engine("sqlite:///:memory:"), init_db(engine)
@pytest.fixture
def session_factory(engine) -> sessionmaker[Session]
@pytest.fixture
def session(session_factory) -> Iterator[Session]   # yields one session, closes it after the test
@pytest.fixture
def settings(tmp_path) -> Settings  # Settings(data_dir=tmp_path, database_url="sqlite:///:memory:", deepseek_api_key="test-key")
```

## Embeddings

`embed.py`:

```python
class Embedder(Protocol):
    dim: int
    def embed(self, texts: list[str]) -> np.ndarray: ...   # shape (len(texts), dim), float32, rows L2-normalised (a zero row stays zero)

class FastEmbedEmbedder:
    def __init__(self, model_name: str, cache_dir: Path) -> None: ...   # loads fastembed.TextEmbedding lazily on first embed()
    dim: int                                                             # 768 for the default model

class HashEmbedder:                     # deterministic, offline; used in tests and the offline E2E
    def __init__(self, dim: int = 256) -> None: ...

def to_blob(vec: np.ndarray) -> bytes: ...           # vec.astype(np.float32).tobytes()
def from_blob(blob: bytes) -> np.ndarray: ...        # np.frombuffer(blob, dtype=np.float32)
def cosine_top_k(query: np.ndarray, matrix: np.ndarray, k: int) -> list[tuple[int, float]]: ...
    # rows of matrix and query are already normalised; returns (row index, similarity) sorted by similarity desc;
    # an empty matrix (shape (0, dim)) returns []
```

## LLM

`llm.py`:

```python
@dataclass
class LLMResult:
    data: dict[str, Any]
    model: str
    input_tokens: int
    output_tokens: int

class LLMError(Exception): ...

class LLMClient(Protocol):
    model: str
    def complete_json(self, *, system: str, user: str, max_tokens: int = 8000) -> LLMResult: ...

class DeepSeekClient:
    def __init__(self, api_key: str, base_url: str, model: str, timeout_s: float = 120.0,
                 http_client: httpx.Client | None = None) -> None: ...   # http_client is passed to openai.OpenAI (tests use MockTransport)

class FakeLLM:
    """Returns queued responses in order. An Exception in the queue is raised instead of returned.
    A callable in the queue is called with (system, user) and its dict return value is used."""
    model = "fake-llm"
    def __init__(self, responses: list[dict[str, Any] | Exception | Callable[[str, str], dict[str, Any]]]) -> None: ...
    calls: list[tuple[str, str]]       # (system, user) for every call, in order
    # returns LLMResult(data, "fake-llm", 10, 5); raises LLMError("FakeLLM has no responses left") when empty

def load_prompt(name: str) -> str: ...   # text of techscan/prompts/<name>.md via importlib.resources
```

## Fetcher

`fetch/http.py`:

```python
@dataclass
class FetchResult:
    url: str                 # final URL after redirects
    status: int
    content: bytes           # b"" when not_modified
    content_type: str        # Content-Type header, "" if absent
    etag: str | None
    last_modified: str | None
    not_modified: bool

class FetchError(Exception): ...
class RobotsDisallowed(FetchError): ...

class Fetcher:
    def __init__(
        self,
        user_agent: str,
        timeout_s: float = 30.0,
        per_domain_delay_s: float = 2.0,
        domain_delays: dict[str, float] | None = None,    # host -> delay, overrides per_domain_delay_s
        client: httpx.Client | None = None,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None: ...
    def get(self, url: str, *, params: dict[str, str] | None = None, etag: str | None = None,
            last_modified: str | None = None, check_robots: bool = True) -> FetchResult: ...
    def close(self) -> None: ...

GDELT_HOST = "api.gdeltproject.org"     # pipeline builds Fetcher with domain_delays={GDELT_HOST: 6.0}
MAX_BYTES = 15_000_000
```

`fetch/text.py`:

```python
def html_to_text(html: bytes | str, url: str | None = None) -> tuple[str | None, str | None, datetime | None]: ...
    # (title, text, published date at 00:00); text None when trafilatura finds no main content
def pdf_to_text(data: bytes) -> str: ...
def normalise_url(url: str) -> str: ...
def content_hash(text: str) -> str: ...
```

## Pipeline stages

Every stage takes an open `Session`, commits its own work, and never raises for a single bad item: it records
the problem on the row (`status`, `status_detail`) or in its stats and moves on.

```python
# fetch/documents.py
@dataclass
class FetchStats:
    fetched: int = 0
    failed: int = 0
    blocked: int = 0
    duplicates: int = 0
def fetch_pending(session: Session, fetcher: Fetcher, snapshot_dir: Path, limit: int, now: datetime) -> FetchStats: ...

# discover/feeds.py
@dataclass
class DiscoverStats:
    sources_polled: int = 0
    queries_run: int = 0
    new_documents: int = 0
    errors: list[str] = field(default_factory=list)
def discover_feeds(session: Session, fetcher: Fetcher, now: datetime, max_items_per_source: int) -> DiscoverStats: ...

# discover/search.py
@dataclass
class SearchHit:
    url: str
    title: str | None
    published_at: datetime | None
    language: str | None
    text: str | None          # set for OpenAlex (title + abstract); None for GDELT
def gdelt_search(fetcher: Fetcher, query: str, language: str, timespan: str = "7d", max_records: int = 50) -> list[SearchHit]: ...
def openalex_search(fetcher: Fetcher, query: str, from_date: date, per_page: int = 25) -> list[SearchHit]: ...
def reconstruct_abstract(inverted: dict[str, list[int]] | None) -> str: ...
def discover_queries(session: Session, fetcher: Fetcher, now: datetime, max_items_per_query: int = 25) -> DiscoverStats: ...

# seed/loader.py
DEFAULT_SOURCES: Path     # techscan/seed/sources.yaml
DEFAULT_QUERIES: Path     # techscan/seed/queries.yaml
def load_seed(session: Session, sources_path: Path = DEFAULT_SOURCES, queries_path: Path = DEFAULT_QUERIES) -> tuple[int, int]: ...

# extract/extractor.py
PROMPT_VERSION = "extract_v1"
@dataclass
class ExtractStats:
    rejected: int = 0
    extracted: int = 0
    not_initiative: int = 0
    failed: int = 0
    evidence: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
def extract_pending(session: Session, llm: LLMClient, *, limit: int, concurrency: int) -> ExtractStats: ...

# resolve.py
@dataclass
class ResolveStats:
    new: int = 0
    merged: int = 0
    llm_decisions: int = 0
def resolve_pending(session: Session, embedder: Embedder, llm: LLMClient, now: datetime) -> ResolveStats: ...

# score.py
def score_initiatives(session: Session, llm: LLMClient, now: datetime, concurrency: int = 8) -> int: ...  # number scored

# queue.py
def week_start_for(now: datetime, tz: str) -> date: ...                 # Monday of the local week
def week_start_utc(week_start: date, tz: str) -> datetime: ...          # that Monday 00:00 local, as naive UTC
def build_queue(session: Session, week_start: date, size: int, rng: random.Random, replace_pending: bool = False) -> int: ...

# pipeline.py
@dataclass
class RunSummary:
    run_id: int | None
    status: str               # success | failed | skipped
    stats: dict[str, Any]
    error: str | None = None
def run_pipeline(session_factory: sessionmaker[Session], settings: Settings, *, fetcher: Fetcher | None = None,
                 llm: LLMClient | None = None, embedder: Embedder | None = None,
                 now_fn: Callable[[], datetime] = utcnow, rng: random.Random | None = None,
                 skip_discover: bool = False) -> RunSummary: ...
```

## Evidence

`extract/schema.py`:

```python
QUOTED_FIELDS = ("initiative_name", "country", "implementing_org", "stage", "start_date",
                 "scale", "funding", "outcomes_claimed", "evidence_level")

class Evidence(BaseModel):
    model_config = ConfigDict(extra="ignore")
    initiative_name: str = Field(min_length=2, max_length=300)
    country: str | None = None
    implementing_org: str | None = None
    partners: list[str] = []
    vendors: list[str] = []
    funders: list[str] = []
    pillars: list[Pillar] = Field(min_length=1)
    areas: list[Area] = []
    professional_tasks: list[ProfessionalTask] = []
    ecosystem_mechanisms: list[EcosystemMechanism] = []
    tech_types: list[TechType] = []
    target_population: str | None = None
    problem_addressed: str | None = None
    what_it_does: str = Field(min_length=10)
    stage: Stage | None = None
    start_date: str | None = None
    scale: str | None = None
    funding: str | None = None
    outcomes_claimed: str | None = None
    evidence_level: EvidenceLevel | None = None
    risks_noted: list[Risk] = []
    supporting_quotes: dict[str, str] = {}
    extraction_confidence: float = Field(default=0.5, ge=0, le=1)

class ExtractionOutput(BaseModel):
    initiatives: list[Evidence] = Field(default_factory=list, max_length=3)
```

Lenient parsing (`field_validator(..., mode="before")`), so small model slips do not cost a retry:
- `country`: upper-case and strip; keep only if it matches `^[A-Z]{2}$` or equals `"INT"`, else `None`.
- List code fields (`pillars`, `areas`, `professional_tasks`, `ecosystem_mechanisms`, `risks_noted`): drop
  codes not in the taxonomy and duplicates, keep order. `tech_types`: unknown codes become `"other"` (once).
- `stage`, `evidence_level`: unknown value becomes `None`.
- `start_date`: keep only `YYYY` or `YYYY-MM` or `YYYY-MM-DD`, else `None`.
- `None` for any list field becomes `[]`; `None` for `supporting_quotes` becomes `{}`.

`extract/quotecheck.py`:

```python
def normalise(text: str) -> str: ...      # NFKC, lower-case, curly quotes to straight, collapse whitespace, strip
def quote_found(quote: str, text: str, threshold: int = 90) -> bool: ...
def apply_quote_check(ev: Evidence, text: str) -> tuple[Evidence | None, list[str]]: ...
```

`extract/prescreen.py`:

```python
SUPPORTED_LANGUAGES = {"en", "zh", "ja", "ko"}
def prescreen(title: str | None, text: str, language: str | None) -> str | None: ...   # None = keep; else the reason
```

## Auth

`auth.py`:

```python
SESSION_COOKIE = "ts_session"
def hash_password(password: str) -> str: ...
def verify_password(password_hash: str, password: str) -> bool: ...
def create_user(session: Session, username: str, password: str, role: str) -> User: ...
def authenticate(session: Session, username: str, password: str) -> User | None: ...
def create_session(session: Session, user: User, days: int, now: datetime) -> str: ...    # returns the raw token
def user_for_token(session: Session, token: str, now: datetime) -> User | None: ...
def delete_session(session: Session, token: str) -> None: ...
```

Error messages (`ValueError`), verbatim:
- `"Username must be 3-32 characters: a-z, 0-9, _ . -"` (pattern `^[a-z0-9_.-]{3,32}$`)
- `"Password must be at least 10 characters"`
- `"Role must be reviewer or viewer"`
- `"User <username> already exists"`

## API app

```python
# api/app.py
def create_app(settings: Settings | None = None, session_factory: sessionmaker[Session] | None = None,
               now_fn: Callable[[], datetime] = utcnow) -> FastAPI: ...
# app.state.settings, app.state.session_factory, app.state.now_fn; routes read "now" from app.state.now_fn()

# api/deps.py
def get_db(request: Request) -> Iterator[Session]: ...
def current_user(request: Request, db: Session = Depends(get_db)) -> User: ...      # 401 "Not signed in"
def require_reviewer(user: User = Depends(current_user)) -> User: ...               # 403 "Reviewer role required"

# api/schemas.py
def iso(dt: datetime | None) -> str | None: ...       # dt.replace(microsecond=0).isoformat() + "Z"
def to_summary(initiative: Initiative, evidence_count: int) -> InitiativeSummary: ...
```

## HTTP API

All endpoints are under `/api`, JSON in and out, datetimes as ISO 8601 UTC with `Z`
(`2026-12-21T03:00:00Z`), dates as `YYYY-MM-DD`. Errors are FastAPI's `{"detail": "<message>"}`.

| Method and path | Who | Success | Errors |
|---|---|---|---|
| `POST /api/auth/login` | anyone | 200 `Me`, sets cookie | 401 `Invalid username or password` |
| `POST /api/auth/logout` | anyone | 204, clears cookie | |
| `GET /api/auth/me` | signed in | 200 `Me` | 401 `Not signed in` |
| `GET /api/meta` | signed in | 200 `Meta` | 401 |
| `GET /api/overview?pillar=A` | signed in | 200 `Overview` | 401 |
| `GET /api/initiatives?...` | signed in | 200 `InitiativePage` | 401, 422 |
| `GET /api/initiatives/{id}` | signed in | 200 `InitiativeDetail` | 401, 404 `Initiative not found` |
| `GET /api/documents/{id}/snapshot` | signed in | 200 raw file | 401, 404 `Snapshot not found` |
| `GET /api/review/queue` | signed in | 200 `ReviewQueue` | 401 |
| `POST /api/initiatives/{id}/label` | reviewer | 200 `InitiativeSummary` | 401, 403 `Reviewer role required`, 404, 422 |
| `DELETE /api/initiatives/{id}/label` | reviewer | 200 `InitiativeSummary` | 401, 403, 404, 409 `No label to undo` |

Cookie: `ts_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` = `session_days` × 86400,
`Secure` only when `settings.cookie_secure`.

Request bodies:

```json
// POST /api/auth/login
{"username": "kyle", "password": "correct horse battery"}
// POST /api/initiatives/{id}/label   (reason_code and note optional)
{"label": "shortlist", "reason_code": "poor_fit_sg", "note": "Check PDPA angle"}
```

`GET /api/initiatives` query parameters: `q` (substring, case-insensitive, over name, summary and
implementing_org), `pillar` (A|B|C), `country` (code), `stage`, `tech` (tech type code), `label` (a label code,
or `unlabelled`), `sort` (`priority` default, `recent` = first_seen_at desc, `name`), `page` (default 1, ≥1),
`page_size` (default 25, 1–100). Ties sort by id desc. Initiatives with `priority` null sort last.

Response shapes (`api/schemas.py`; the TypeScript types in `frontend/src/api/types.ts` mirror them exactly):

```ts
type Me = { id: number; username: string; role: "reviewer" | "viewer" };

type CodeLabel = { code: string; name: string };
type Meta = {
  pillars: CodeLabel[]; areas: CodeLabel[]; professional_tasks: CodeLabel[]; ecosystem_mechanisms: CodeLabel[];
  tech_types: CodeLabel[]; stages: CodeLabel[]; evidence_levels: CodeLabel[]; risks: CodeLabel[];
  labels: (CodeLabel & { key: string })[];        // key "1".."5" from LABEL_KEYS
  reason_codes: CodeLabel[]; checklist_items: CodeLabel[];
  countries: string[];                            // distinct non-null Initiative.country, sorted
};

type Scores = { relevance: number; novelty: number; evidence: number; maturity: number; transferability: number };

type InitiativeSummary = {
  id: number; name: string; country: string | null; implementing_org: string | null;
  pillars: string[]; areas: string[]; tech_types: string[];
  stage: string | null; summary: string | null;
  priority: number | null; scores: Partial<Scores>; risk_level: string | null;
  suggested_label: string | null; suggested_confidence: number | null; suggested_reason: string | null;
  label: string | null; first_seen_at: string; evidence_count: number;
};

type EvidenceItem = {
  document_id: number; url: string; title: string | null; source_name: string | null;
  published_at: string | null; fetched_at: string | null; language: string | null;
  quotes: Record<string, string>; has_snapshot: boolean;
};
type TimelineEvent = { kind: "first_seen" | "stage_change" | "evidence_added"; from_stage: string | null;
                       to_stage: string | null; occurred_at: string; document_id: number | null };
type LabelEntry = { label: string; reason_code: string | null; note: string | null; username: string;
                    suggested_label: string | null; created_at: string };
type ChecklistEntry = { item: string; answer: "yes" | "partly" | "no" | "unknown"; note: string };

type InitiativeDetail = InitiativeSummary & {
  professional_tasks: string[]; ecosystem_mechanisms: string[];
  partners: string[]; vendors: string[]; funders: string[]; risks: string[];
  problem_addressed: string | null; target_population: string | null;
  evidence_level: string | null; start_date: string | null; scale: string | null; funding: string | null;
  outcomes_claimed: string | null;
  score_reasons: Partial<Record<keyof Scores, string>>;
  checklist: ChecklistEntry[]; risk_reasons: string[];
  evidence: EvidenceItem[];          // newest fetched first
  timeline: TimelineEvent[];         // oldest first
  labels: LabelEntry[];              // newest first
};

type InitiativePage = { items: InitiativeSummary[]; total: number; page: number; page_size: number };

type Overview = {
  week_start: string;
  kpis: { new_this_week: number; updates_this_week: number; to_review: number; review_minutes_left: number;
          shortlisted: number };
  top_picks: InitiativeSummary[];    // up to 5: first seen this week, highest priority first
  updates: { initiative_id: number; name: string; from_stage: string | null; to_stage: string | null;
             occurred_at: string }[];  // stage_change events this week, newest first, up to 10
  new_by_pillar: { week_start: string; A: number; B: number; C: number }[];   // 12 weeks, oldest first
  last_run: { started_at: string; finished_at: string | null; status: string;
              new_documents: number; initiatives_new: number } | null;
};

type QueueEntry = { queue_item_id: number; position: number; reason: "top" | "uncertain" | "explore";
                    status: "pending" | "done"; initiative: InitiativeSummary };
type ReviewQueue = { week_start: string; total: number; done: number; minutes_left: number; items: QueueEntry[] };
```

Rules behind the numbers:
- `week_start` is `week_start_for(now, settings.timezone)`; "this week" means `first_seen_at` (or
  `occurred_at`) ≥ that Monday 00:00 local time, converted to UTC.
- With `?pillar=X` on Overview, `top_picks`, `new_this_week`, `updates_this_week` and `updates` count only
  initiatives whose `pillars` contain X; the other KPIs ignore the filter.
- `to_review` = pending queue items this week; `review_minutes_left` = `ceil(to_review * 1.5)`;
  `shortlisted` = initiatives with label `shortlist` or `trial_candidate`.
- `minutes_left` in `ReviewQueue` uses the same formula on its pending items. Queue items are ordered by
  `position`.
- `evidence_count` = number of `Extraction` rows linked to the initiative.

Label rules: `POST` adds a `Label` row (with `suggested_label` copied from the initiative), sets
`Initiative.label` and `labelled_at`, and marks this week's queue item for the initiative `done` if there is
one. `DELETE` removes the newest `Label` row, sets `Initiative.label` to the next newest row's label (or
`None`, with `labelled_at` `None`), and sets the queue item back to `pending` when the label becomes `None`.

## CLI

`techscan` (typer app `techscan.cli:app`):

| Command | Does | Output on success |
|---|---|---|
| `techscan init-db` | create tables | `Database ready: <db_url>` |
| `techscan seed` | load seed sources and queries | `Seeded <n> sources and <m> queries` |
| `techscan create-user USERNAME --role reviewer\|viewer [--password P]` | add a user; prompts for the password twice when `--password` is absent | `Created reviewer <username>` |
| `techscan sources-check` | fetch every enabled source once and count feed entries | one line per source: `OK   <n> entries  <name>` or `FAIL <error>  <name>` |
| `techscan run [--skip-discover]` | run the pipeline once | `Run <id> <status>` then the stats as `key: value` lines |
| `techscan queue-rebuild` | rebuild this week's pending queue items | `Queued <n> items for week of <YYYY-MM-DD>` |
| `techscan serve [--host 127.0.0.1] [--port 8000] [--no-scheduler]` | start the API, the dashboard and the scheduler | uvicorn log |

A `ValueError` from a command prints `Error: <message>` to stderr and exits 1.

## Frontend API client

`frontend/src/api/client.ts`:

```ts
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type LibraryParams = { q?: string; pillar?: string; country?: string; stage?: string; tech?: string;
                              label?: string; sort?: "priority" | "recent" | "name"; page?: number; page_size?: number };
export const api: {
  login(username: string, password: string): Promise<Me>;
  logout(): Promise<void>;
  me(): Promise<Me>;
  meta(): Promise<Meta>;
  overview(pillar?: string): Promise<Overview>;
  initiatives(params: LibraryParams): Promise<InitiativePage>;
  initiative(id: number): Promise<InitiativeDetail>;
  queue(): Promise<ReviewQueue>;
  label(id: number, body: { label: string; reason_code?: string | null; note?: string | null }): Promise<InitiativeSummary>;
  undoLabel(id: number): Promise<InitiativeSummary>;
};
```

Every call uses `fetch("/api" + path, { method, credentials: "same-origin", headers, body })`. A JSON body sets
`Content-Type: application/json`. A non-2xx response throws `ApiError(status, body.detail ?? response.statusText)`.
204 resolves to `undefined`. Query strings leave out empty and undefined parameters.

TanStack Query keys: `["me"]`, `["meta"]`, `["overview", pillar ?? "all"]`, `["initiatives", params]`,
`["initiative", id]`, `["queue"]`.

## Frontend shared modules

Page tasks import these; they never redefine them. SGDS React components come from
`@govtechsg/sgds-web-component/react` (see `references/sgds.md`).

`frontend/src/auth.tsx` (T19):

```ts
export function AuthProvider(props: { children: ReactNode }): JSX.Element;
export function useAuth(): {
  user: Me | null; loading: boolean; isReviewer: boolean;
  signIn(username: string, password: string): Promise<void>;
  signOut(): Promise<void>;
};
export function RequireAuth(props: { children: ReactNode }): JSX.Element;
```

`frontend/src/components/common.tsx` (T26):

```ts
export const PILLAR_VARIANT: { A: "primary"; B: "cyan"; C: "purple" };
export function PillarBadge(props: { code: string }): JSX.Element;        // "A · Families", "B · Professionals", "C · Ecosystem"
export function PillarBadges(props: { codes: string[] }): JSX.Element;
export function countryName(code: string | null): string;                 // null → "Unknown country", INT → "International", EU → "European Union"
export function formatDate(iso: string | null): string;                   // "21 Dec 2026" (Asia/Singapore); "—" for null; accepts "YYYY-MM-DD" too
export function formatPercent(fraction: number | null): string;           // 0.72 → "72%"; null → "—"
export function useMeta(): UseQueryResult<Meta>;
export function nameFor(list: CodeLabel[] | undefined, code: string | null): string;   // name, else the code; "—" for null
export function ScoreSummary(props: { item: InitiativeSummary }): JSX.Element;
//   "Priority 4.3 · Relevance 5 · Novelty 4 · Evidence 3 · Maturity 3 · Transfer 4"; "—" for any missing number
export function LoadingState(): JSX.Element;                              // <SgdsSpinner label="Loading" />
export function ErrorState(props: { error: unknown }): JSX.Element;       // <SgdsAlert variant="danger" show>{message}</SgdsAlert>
```

`frontend/src/test/utils.tsx` (T19):

```ts
export type MockResponse = { status: number; body?: unknown };
export function json(body: unknown, status?: number): MockResponse;          // status default 200
export type MockCall = { method: string; url: string; body: unknown };        // url = path with query, e.g. "/api/initiatives?pillar=A&page=1"
export function mockApi(routes: Record<string, MockResponse | ((call: MockCall) => MockResponse)>): { calls: MockCall[] };
//   keys look like "GET /api/overview" or "POST /api/initiatives/7/label"; lookup tries
//   `${method} ${path with query}` first, then `${method} ${path}`; unmatched → 404 {"detail": "Not mocked: <method> <url>"};
//   body in MockCall is the parsed JSON request body or null; 204 responses have no body.
export function renderWithProviders(ui: ReactElement, opts?: { route?: string; path?: string }): RenderResult;
//   fresh QueryClient (retry: false), MemoryRouter at opts.route (default "/"), AuthProvider;
//   with opts.path, ui is rendered as <Routes><Route path={opts.path} element={ui} /></Routes>
export const fixtures: {
  me: Me;          // {id: 1, username: "kyle", role: "reviewer"}
  viewer: Me;      // {id: 2, username: "ana", role: "viewer"}
  meta: Meta;      // every list from interfaces.md#taxonomy (code + English name, labels with keys "1"–"5"), countries ["GB", "KR", "NL"]
  summary(o?: Partial<InitiativeSummary>): InitiativeSummary;   // defaults: id 7, name "AI case-note assistant", country "GB",
                   // implementing_org "Leeds City Council", pillars ["B"], stage "pilot", priority 4.3, all five scores set,
                   // suggested_label "shortlist", suggested_confidence 0.72, label null, first_seen_at "2026-12-21T03:00:00Z", evidence_count 1
  detail(o?: Partial<InitiativeDetail>): InitiativeDetail;      // summary() plus one evidence item (document_id 11, has_snapshot true,
                   // quotes {"stage": "The pilot started in March"}), a first_seen event, empty labels
  queue(o?: Partial<ReviewQueue>): ReviewQueue;                 // week_start "2026-12-21", three pending items with ids 7, 8, 9
};
```

Pages sign in through `mockApi({"GET /api/auth/me": json(fixtures.me), ...})`.

`suggested_confidence` is a fraction from 0 to 1; pages show it with `formatPercent`.
Pillar colours for custom graphics are the CSS variables `--ts-pillar-a`, `--ts-pillar-b`, `--ts-pillar-c`
defined in `src/styles.css`.
