from __future__ import annotations

import json
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, model_validator


class TestCase(BaseModel):
    input: dict
    expected: Any
    label: str = ""


class TraceStep(BaseModel):
    step_number: int
    line_number: int
    code_line: str
    variables: dict
    step_explanation: str
    event: str = "line"


class TraceResult(BaseModel):
    steps: list[TraceStep]
    final_output: Any
    stdout: str
    error: Optional[str] = None


class StatusUpdate(BaseModel):
    status: Literal["not_started", "needs_review", "mastered"]


class TraceRequest(BaseModel):
    problem_id: str
    test_case_index: Optional[int] = Field(default=None, ge=0)
    custom_input: Optional[dict] = None
    custom_code: Optional[str] = None


class RunCodeRequest(BaseModel):
    code: str
    function_name: str
    test_cases: list[dict]
    problem_id: Optional[str] = None


class Judge0TestKeyRequest(BaseModel):
    judge0_provider: Literal["godbolt", "rapidapi", "custom"] = "godbolt"
    judge0_base_url: Optional[str] = Field(default=None, max_length=240)


class RemoteRunCodeRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64_000)
    language: Literal["java", "cpp"]
    function_name: str = Field(..., min_length=1, max_length=80, pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,79}$")
    test_cases: list[dict] = Field(default_factory=list, max_length=30)
    problem_id: Optional[str] = None
    judge0_provider: Literal["godbolt", "rapidapi", "custom"] = "godbolt"
    judge0_base_url: Optional[str] = Field(default=None, max_length=240)


class RemoteTraceRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64_000)
    language: Literal["java", "cpp"]
    function_name: str = Field(..., min_length=1, max_length=80, pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,79}$")
    func_args: dict = Field(default_factory=dict)
    problem_id: Optional[str] = None
    judge0_provider: Literal["godbolt", "rapidapi", "custom"] = "godbolt"
    judge0_base_url: Optional[str] = Field(default=None, max_length=240)


class LeetCodeFetchRequest(BaseModel):
    query: str


class PlatformFetchRequest(BaseModel):
    platform: Literal["leetcode", "hackerrank", "codeforces"] = "leetcode"
    query: str


class SqlRunRequest(BaseModel):
    question_id: str
    query: str


class RetentionReviewRequest(BaseModel):
    problem_id: str
    recall_score: Literal["blank", "hesitant", "instant"]
    type: Literal["python", "sql"] = "python"
    meta: Optional[dict] = None


class SaveSolutionRequest(BaseModel):
    problem_id: str = Field(..., min_length=1, max_length=120)
    code: str = Field(..., min_length=1, max_length=64_000)
    type: Literal["python", "sql", "javascript", "typescript", "java", "cpp"] = "python"
    meta: Optional[dict] = None


class SaveNoteRequest(BaseModel):
    problem_id: str
    content: str = Field(default="", max_length=8000)


class ScheduleRevisionRequest(BaseModel):
    problem_id: str
    days_from_now: int = Field(default=1, ge=1, le=365)
    type: Literal["python", "sql"] = "python"
    meta: Optional[dict] = None


class AddProblemRequest(BaseModel):
    lc_number: int = Field(default=0, ge=0, le=100_000)
    platform: str = Field(default="leetcode", max_length=40)
    platform_ref: str = Field(default="", max_length=80)
    external_url: str = Field(default="", max_length=500)
    description_preview: str = Field(default="", max_length=12_000)
    title_slug: str = Field(default="", max_length=160)
    tags: list[str] = Field(default_factory=list, max_length=30)
    title: str = Field(..., min_length=1, max_length=200)
    difficulty: str = Field(default="Medium", max_length=32)
    pattern: str = Field(default="General", max_length=80)
    tier: str = Field(default="custom", max_length=32)
    day_id: str = Field(default="day1", pattern=r"^day(?:[1-9]|1[0-3])$")
    explanation_30sec: str = Field(default="", max_length=8000)
    brute_force_note: str = Field(default="Exhaustive brute force approach.", max_length=4000)
    optimal_approach: str = Field(default="", max_length=8000)
    time_complexity: str = Field(default="O(n)", max_length=120)
    space_complexity: str = Field(default="O(1)", max_length=120)
    solution_code: str = Field(..., max_length=64_000)
    function_name: str = Field(default="solution", min_length=1, max_length=80, pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,79}$")
    test_cases: list[TestCase] = Field(default_factory=list, max_length=50)
    status: Literal["not_started", "needs_review", "mastered"] = "not_started"

    @model_validator(mode="after")
    def validate_urls(self):
        url = (self.external_url or "").strip()
        if url and not (url.startswith("https://") or url.startswith("http://")):
            raise ValueError("external_url must start with https:// or http://")
        return self


class GuestSyncPayload(BaseModel):
    drafts: dict[str, str] = Field(default_factory=dict)
    custom_cases: dict[str, list[dict]] = Field(default_factory=dict)
    editor_prefs: dict = Field(default_factory=dict)
    last_problem_id: Optional[str] = None
    last_sql_id: Optional[str] = None
    mode: Literal["python", "sql", "interview"] = "python"
    python_progress: dict[str, str] = Field(default_factory=dict)
    sql_progress: dict[str, str] = Field(default_factory=dict)
    notes: dict[str, str] = Field(default_factory=dict)
    solutions: dict[str, dict] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_guest_size(self):
        encoded = json.dumps(self.model_dump(), ensure_ascii=False)
        if len(encoded) > 1_500_000:
            raise ValueError("Guest sync payload exceeds 1.5 MB limit.")
        return self


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=64)
    guest_data: Optional[GuestSyncPayload] = None


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)
    guest_data: Optional[GuestSyncPayload] = None


class WorkspaceStateRequest(BaseModel):
    state: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_size(self):
        encoded = json.dumps(self.state, ensure_ascii=False)
        if len(encoded) > 1_000_000:
            raise ValueError("Workspace state exceeds 1 MB limit.")
        return self


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class ResetPasswordRequest(BaseModel):
    identifier: str = Field(..., min_length=2, max_length=120)
    recovery_key: str = Field(..., min_length=6, max_length=64)
    new_password: str = Field(..., min_length=6, max_length=128)


class BackupImportRequest(BaseModel):
    backup: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_backup(self):
        encoded = json.dumps(self.backup, ensure_ascii=False)
        if len(encoded) > 1_500_000:
            raise ValueError("Backup file exceeds 1.5 MB limit.")
        cp = self.backup.get("custom_problems")
        if cp is not None and not isinstance(cp, list):
            raise ValueError("Invalid backup format: custom_problems must be a list.")
        if isinstance(cp, list) and len(cp) > 250:
            raise ValueError("Too many custom problems in backup (max 250).")
        for key, max_len in (("notes", 500), ("solutions", 500), ("retention", 1000)):
            val = self.backup.get(key)
            if val is not None and not isinstance(val, dict):
                raise ValueError(f"Invalid backup format: {key} must be an object.")
            if isinstance(val, dict) and len(val) > max_len:
                raise ValueError(f"Too many {key} entries in backup (max {max_len}).")
        iv = self.backup.get("mock_interviews")
        if iv is not None and not isinstance(iv, list):
            raise ValueError("Invalid backup format: mock_interviews must be a list.")
        if isinstance(iv, list) and len(iv) > 100:
            raise ValueError("Too many mock interviews in backup (max 100).")
        return self


class ResumeParseRequest(BaseModel):
    resume_text: str = Field(default="", max_length=25_000)
    resume_pdf_base64: str = Field(default="", max_length=4_500_000)
    filename: str = Field(default="", max_length=160)


class InterviewTestKeyRequest(BaseModel):
    provider: str = Field(default="gemini", min_length=2, max_length=40)
    model: Optional[str] = Field(default=None, max_length=120)
    custom_base_url: Optional[str] = Field(default=None, max_length=240)


class InterviewStartRequest(BaseModel):
    provider: str = Field(default="gemini", min_length=2, max_length=40)
    model: Optional[str] = Field(default=None, max_length=120)
    custom_base_url: Optional[str] = Field(default=None, max_length=240)
    target_role: str = Field(default="Backend / SDE-1", min_length=2, max_length=80)
    interview_type: Literal["resume_deep_dive", "technical_mixed", "behavioral_system"] = "resume_deep_dive"
    max_turns: int = Field(default=6, ge=3, le=12)
    resume_text: Optional[str] = Field(default=None, max_length=20_000)
    resume_skills: list[str] = Field(default_factory=list)


class InterviewTurnRequest(BaseModel):
    provider: str = Field(default="gemini", min_length=2, max_length=40)
    model: Optional[str] = Field(default=None, max_length=120)
    custom_base_url: Optional[str] = Field(default=None, max_length=240)
    interview_id: Optional[str] = Field(default=None, max_length=64)
    answer: str = Field(..., min_length=1, max_length=6000)
    code_context: str = Field(default="", max_length=10_000)
    # Ephemeral state fallback when running without an account login
    ephemeral_session: Optional[dict] = None


class InterviewFinishRequest(BaseModel):
    provider: str = Field(default="gemini", min_length=2, max_length=40)
    model: Optional[str] = Field(default=None, max_length=120)
    custom_base_url: Optional[str] = Field(default=None, max_length=240)
    interview_id: Optional[str] = Field(default=None, max_length=64)
    ephemeral_session: Optional[dict] = None
