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
    judge0_provider: Literal["rapidapi", "custom"] = "rapidapi"
    judge0_base_url: Optional[str] = Field(default=None, max_length=240)


class RemoteRunCodeRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64_000)
    language: Literal["java", "cpp"]
    function_name: str = Field(..., min_length=1, max_length=80, pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,79}$")
    test_cases: list[dict] = Field(default_factory=list, max_length=30)
    problem_id: Optional[str] = None
    judge0_provider: Literal["rapidapi", "custom"] = "rapidapi"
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
    problem_id: str
    code: str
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
    lc_number: int = 0
    platform: str = "leetcode"
    platform_ref: str = ""
    external_url: str = ""
    description_preview: str = ""
    title_slug: str = ""
    tags: list[str] = Field(default_factory=list)
    title: str
    difficulty: str = "Medium"
    pattern: str = "General"
    tier: str = "custom"
    day_id: str = "day1"
    explanation_30sec: str = ""
    brute_force_note: str = "Exhaustive brute force approach."
    optimal_approach: str = ""
    time_complexity: str = "O(n)"
    space_complexity: str = "O(1)"
    solution_code: str
    function_name: str = "solution"
    test_cases: list[TestCase] = Field(default_factory=list)
    status: Literal["not_started", "needs_review", "mastered"] = "not_started"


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
        if len(self.backup.get("custom_problems") or []) > 250:
            raise ValueError("Too many custom problems in backup (max 250).")
        if len(self.backup.get("notes") or {}) > 500:
            raise ValueError("Too many notes in backup (max 500).")
        if len(self.backup.get("solutions") or {}) > 500:
            raise ValueError("Too many saved solutions in backup (max 500).")
        if len(self.backup.get("mock_interviews") or []) > 100:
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
