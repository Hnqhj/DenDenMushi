from __future__ import annotations

import audioop
import base64
import inspect
import io
import json
import mimetypes
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import wave
from datetime import datetime
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import Depends, Header, HTTPException, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator


APP_ROOT = Path(__file__).resolve().parents[1]
APP_CONFIG_PATH = APP_ROOT / "app-config.json"


def _load_app_config() -> dict[str, Any]:
    try:
        with APP_CONFIG_PATH.open("r", encoding="utf-8") as file:
            parsed = json.load(file)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


APP_CONFIG = _load_app_config()
APP_DEFAULTS = APP_CONFIG.get("defaults") if isinstance(APP_CONFIG.get("defaults"), dict) else {}
APP_VERSION = str(APP_CONFIG.get("version") or "0.0.0")
DEFAULT_DATA_DIR = Path(
    os.environ.get("TTS_DATA_DIR")
    or Path(os.environ.get("LOCALAPPDATA", str(APP_ROOT)))
    / str(APP_CONFIG.get("dataDirName") or "ResolveTTSStudio")
)
DEFAULT_OUTPUT_DIR = Path(os.environ.get("TTS_OUTPUT_DIR") or DEFAULT_DATA_DIR / "outputs")
DEFAULT_INDEX_TTS_ROOT = Path(
    os.environ.get("INDEX_TTS_ROOT")
    or APP_DEFAULTS.get("indexTtsRoot")
    or r"F:\index-tts-V21"
)
DEFAULT_HF_ENDPOINT = os.environ.get("HF_ENDPOINT") or APP_DEFAULTS.get("hfEndpoint") or ""
DEFAULT_HF_HOME = Path(os.environ.get("HF_HOME") or DEFAULT_INDEX_TTS_ROOT / "hf_cache")
DEFAULT_VOXCPM2_MODEL = os.environ.get("VOXCPM2_MODEL_DIR") or APP_DEFAULTS.get("voxcpm2Model") or ""
DEFAULT_MIMO_BASE_URL = os.environ.get("MIMO_BASE_URL") or APP_DEFAULTS.get("mimoBaseUrl") or "https://api.xiaomimimo.com/v1"
DEFAULT_MIMO_MODEL = os.environ.get("MIMO_MODEL") or APP_DEFAULTS.get("mimoModel") or "mimo-v2.5-tts-voiceclone"
API_TOKEN = os.environ.get("TTS_API_TOKEN", "").strip()
ALLOW_NO_TOKEN = os.environ.get("TTS_ALLOW_NO_TOKEN", "").strip().lower() in {"1", "true", "yes", "on"}
ALLOW_ALL_CORS = os.environ.get("TTS_ALLOW_ALL_CORS", "").strip().lower() in {"1", "true", "yes", "on"}
LOCAL_ORIGIN_REGEX = r"^(file://|null|https?://(127\.0\.0\.1|localhost)(:\d+)?)$"
MODEL_CACHE: dict[tuple[str, str | None, bool, bool, bool], Any] = {}
MODEL_LOCK = threading.Lock()
INFER_LOCK = threading.Lock()
VOXCPM_WORKERS: dict[tuple[str, str | None], "VoxCpmWorkerClient"] = {}
VOXCPM_WORKER_LOCK = threading.Lock()

if DEFAULT_HF_ENDPOINT:
    os.environ.setdefault("HF_ENDPOINT", str(DEFAULT_HF_ENDPOINT))
if DEFAULT_HF_HOME:
    os.environ.setdefault("HF_HOME", str(DEFAULT_HF_HOME))
    os.environ.setdefault("HF_HUB_CACHE", str(DEFAULT_HF_HOME / "hub"))
    os.environ.setdefault("TRANSFORMERS_CACHE", str(DEFAULT_HF_HOME / "hub"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("PYTHONNOUSERSITE", "1")


def _verify_api_token(
    authorization: str | None = Header(default=None),
    x_tts_token: str | None = Header(default=None),
) -> None:
    if not API_TOKEN:
        if ALLOW_NO_TOKEN:
            return
        raise HTTPException(
            status_code=401,
            detail="TTS_API_TOKEN is required. Set TTS_ALLOW_NO_TOKEN=1 only for local development.",
        )

    bearer_prefix = "Bearer "
    bearer_token = ""
    if authorization and authorization.startswith(bearer_prefix):
        bearer_token = authorization[len(bearer_prefix):].strip()

    if bearer_token == API_TOKEN or (x_tts_token or "").strip() == API_TOKEN:
        return

    raise HTTPException(status_code=401, detail="Invalid or missing TTS API token.")


app = FastAPI(
    title="电话虫声纹处理台 API",
    version=APP_VERSION,
    dependencies=[Depends(_verify_api_token)],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if ALLOW_ALL_CORS else [],
    allow_origin_regex=None if ALLOW_ALL_CORS else LOCAL_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type", "X-TTS-Token"],
)


class HealthResponse(BaseModel):
    ok: bool
    version: str
    loaded_models: int
    data_dir: str
    output_dir: str


class CloneRequest(BaseModel):
    provider: str = "indextts2"
    model_dir: str = ""
    reference_audio_path: str | None = None
    text: str = Field(min_length=1, max_length=8000)
    output_dir: str | None = None
    output_name: str | None = None
    indextts_code_dir: str | None = None
    voxcpm_python: str | None = None
    voxcpm_code_dir: str | None = None
    voxcpm_style_prompt: str | None = None
    voxcpm_prompt_text: str | None = None
    voxcpm_use_ultimate_clone: bool = False
    voxcpm_cfg_value: float = 2.0
    voxcpm_inference_timesteps: int = 10
    voxcpm_load_denoiser: bool = False
    mimo_api_key: str | None = None
    mimo_base_url: str = DEFAULT_MIMO_BASE_URL
    mimo_model: str = DEFAULT_MIMO_MODEL
    mimo_voice: str | None = None
    mimo_style_prompt: str | None = None
    mimo_audio_format: str = "wav"
    mimo_timeout_seconds: int = 600
    emotion_mode: str = "none"
    emotion_audio_path: str | None = None
    emotion_weight: float = 0.8
    emotion_vector: list[float] | None = None
    emotion_text: str | None = None
    emotion_random: bool = False
    use_fp16: bool = False
    use_cuda_kernel: bool = False
    use_deepspeed: bool = False
    verbose: bool = True

    @field_validator("provider")
    @classmethod
    def provider_must_be_supported(cls, value: str) -> str:
        normalized = (value or "indextts2").strip().lower()
        if normalized not in {"indextts2", "voxcpm2", "mimo"}:
            raise ValueError("provider must be one of: indextts2, voxcpm2, mimo")
        return normalized

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("text cannot be blank")
        return value.strip()

    @field_validator("emotion_mode")
    @classmethod
    def emotion_mode_must_be_supported(cls, value: str) -> str:
        normalized = (value or "none").strip().lower()
        if normalized not in {"none", "audio", "vector", "text"}:
            raise ValueError("emotion_mode must be one of: none, audio, vector, text")
        return normalized

    @field_validator("emotion_weight")
    @classmethod
    def emotion_weight_must_be_in_range(cls, value: float) -> float:
        if value < 0 or value > 1.6:
            raise ValueError("emotion_weight must be between 0 and 1.6")
        return value

    @field_validator("emotion_vector")
    @classmethod
    def emotion_vector_must_be_valid(cls, value: list[float] | None) -> list[float] | None:
        if value is None:
            return value
        if len(value) != 8:
            raise ValueError("emotion_vector must contain 8 values")
        if any(item < 0 or item > 1.4 for item in value):
            raise ValueError("emotion_vector values must be between 0 and 1.4")
        if sum(value) > 1.5:
            raise ValueError("emotion_vector sum must not exceed 1.5")
        return value

    @field_validator("voxcpm_cfg_value")
    @classmethod
    def voxcpm_cfg_value_must_be_in_range(cls, value: float) -> float:
        if value < 0.1 or value > 5:
            raise ValueError("voxcpm_cfg_value must be between 0.1 and 5")
        return value

    @field_validator("voxcpm_inference_timesteps")
    @classmethod
    def voxcpm_timesteps_must_be_in_range(cls, value: int) -> int:
        if value < 4 or value > 40:
            raise ValueError("voxcpm_inference_timesteps must be between 4 and 40")
        return value

    @field_validator("mimo_audio_format")
    @classmethod
    def mimo_audio_format_must_be_supported(cls, value: str) -> str:
        normalized = (value or "wav").strip().lower()
        if normalized not in {"wav", "mp3", "pcm16"}:
            raise ValueError("mimo_audio_format must be one of: wav, mp3, pcm16")
        return normalized

    @field_validator("mimo_timeout_seconds")
    @classmethod
    def mimo_timeout_must_be_in_range(cls, value: int) -> int:
        if value < 30 or value > 3600:
            raise ValueError("mimo_timeout_seconds must be between 30 and 3600")
        return value


class CloneResponse(BaseModel):
    ok: bool
    output_path: str
    elapsed_seconds: float
    cached_model: bool


def _resolve_existing_path(raw_path: str, *, expect_dir: bool) -> Path:
    path = Path(raw_path).expanduser().resolve()
    if expect_dir and not path.is_dir():
        raise HTTPException(status_code=400, detail=f"Directory does not exist: {path}")
    if not expect_dir and not path.is_file():
        raise HTTPException(status_code=400, detail=f"File does not exist: {path}")
    return path


def _resolve_optional_existing_file(raw_path: str | None) -> Path | None:
    if not raw_path:
        return None
    return _resolve_existing_path(raw_path, expect_dir=False)


def _resolve_model_dir(raw_model_dir: str, code_dir: Path | None) -> tuple[Path, Path]:
    model_dir = _resolve_existing_path(raw_model_dir, expect_dir=True)
    cfg_path = model_dir / "config.yaml"
    if cfg_path.is_file():
        return model_dir, cfg_path

    candidates = [
        model_dir / "checkpoints",
        code_dir / "checkpoints" if code_dir else None,
        DEFAULT_INDEX_TTS_ROOT / "checkpoints",
    ]

    for candidate in candidates:
        if not candidate:
            continue
        candidate_cfg = candidate / "config.yaml"
        if candidate_cfg.is_file():
            return candidate.resolve(), candidate_cfg.resolve()

    raise HTTPException(
        status_code=400,
        detail=(
            f"Missing config.yaml in model directory: {model_dir}. "
            "Use F:\\index-tts-V21\\checkpoints as model directory, or choose "
            "F:\\index-tts-V21 as the IndexTTS2 code directory."
        ),
    )


def _safe_output_name(raw_name: str | None, provider: str = "indextts2", extension: str = "wav") -> str:
    output_extension = (extension or "wav").strip().lower().lstrip(".")
    if output_extension not in {"wav", "mp3"}:
        output_extension = "wav"

    if raw_name:
        stem = Path(raw_name).stem
    else:
        stem = f"{provider}_clone_{datetime.now().strftime('%Y%m%d_%H%M%S')}"

    stem = re.sub(r"[^\w.-]+", "_", stem, flags=re.UNICODE).strip("._")
    if not stem:
        stem = f"{provider}_clone_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    return f"{stem}.{output_extension}"


def _configure_hf_cache(indextts_code_dir: Path | None) -> None:
    if not indextts_code_dir:
        return

    hf_home = indextts_code_dir / "hf_cache"
    hf_cache = hf_home / "hub"
    if not hf_cache.is_dir():
        return

    os.environ["HF_HOME"] = str(hf_home)
    os.environ["HF_HUB_CACHE"] = str(hf_cache)
    os.environ["TRANSFORMERS_CACHE"] = str(hf_cache)
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

    # IndexTTS2's infer_v2.py overwrites HF_HUB_CACHE with a relative path.
    # Patch the already-imported HuggingFace constants so local cache lookups stay stable.
    try:
        import huggingface_hub.constants as hf_constants

        hf_constants.HF_HOME = str(hf_home)
        hf_constants.HF_HUB_CACHE = str(hf_cache)
    except Exception:
        pass


def _load_indextts_class(indextts_code_dir: Path | None):
    if indextts_code_dir:
        _configure_hf_cache(indextts_code_dir)

        code_dir = str(indextts_code_dir)
        if code_dir not in sys.path:
            sys.path.insert(0, code_dir)

    try:
        from indextts.infer_v2 import IndexTTS2
    except Exception as exc:  # pragma: no cover - depends on user environment
        hint = (
            "Cannot import indextts.infer_v2.IndexTTS2. Install IndexTTS2 in this "
            "Python environment or choose the local IndexTTS2 source code directory."
        )
        raise HTTPException(status_code=500, detail=f"{hint} Error: {exc}") from exc

    _configure_hf_cache(indextts_code_dir)
    return IndexTTS2


def _filter_supported_kwargs(callable_obj: Any, kwargs: dict[str, Any]) -> dict[str, Any]:
    try:
        signature = inspect.signature(callable_obj)
    except (TypeError, ValueError):
        return kwargs

    if any(param.kind == inspect.Parameter.VAR_KEYWORD for param in signature.parameters.values()):
        return kwargs

    return {key: value for key, value in kwargs.items() if key in signature.parameters}


def _get_model(request: CloneRequest, model_dir: Path, cfg_path: Path, code_dir: Path | None):
    cache_key = (
        str(model_dir),
        str(code_dir) if code_dir else None,
        request.use_fp16,
        request.use_cuda_kernel,
        request.use_deepspeed,
    )

    with MODEL_LOCK:
        cached = MODEL_CACHE.get(cache_key)
        if cached is not None:
            return cached, True

        IndexTTS2 = _load_indextts_class(code_dir)
        _configure_hf_cache(code_dir)
        init_kwargs = {
            "cfg_path": str(cfg_path),
            "model_dir": str(model_dir),
            "use_fp16": request.use_fp16,
            "is_fp16": request.use_fp16,
            "use_cuda_kernel": request.use_cuda_kernel,
            "use_deepspeed": request.use_deepspeed,
        }
        supported_kwargs = _filter_supported_kwargs(IndexTTS2, init_kwargs)

        try:
            model = IndexTTS2(**supported_kwargs)
        except TypeError as exc:
            # Some older builds accept is_fp16 instead of use_fp16, or vice versa.
            fallback_kwargs = dict(supported_kwargs)
            if "use_fp16" in fallback_kwargs and "is_fp16" in init_kwargs:
                fallback_kwargs.pop("use_fp16", None)
                fallback_kwargs["is_fp16"] = request.use_fp16
            elif "is_fp16" in fallback_kwargs and "use_fp16" in init_kwargs:
                fallback_kwargs.pop("is_fp16", None)
                fallback_kwargs["use_fp16"] = request.use_fp16
            try:
                model = IndexTTS2(**fallback_kwargs)
            except Exception as fallback_exc:  # pragma: no cover - depends on user environment
                raise HTTPException(status_code=500, detail=f"Failed to load IndexTTS2: {fallback_exc}") from exc
        except Exception as exc:  # pragma: no cover - depends on user environment
            raise HTTPException(status_code=500, detail=f"Failed to load IndexTTS2: {exc}") from exc

        MODEL_CACHE[cache_key] = model
        return model, False


def _infer(model: Any, request: CloneRequest, reference_audio: Path, output_path: Path) -> None:
    emotion_audio = None
    if request.emotion_mode == "audio":
        if not request.emotion_audio_path:
            raise HTTPException(status_code=400, detail="Emotion audio mode requires emotion_audio_path.")
        emotion_audio = _resolve_existing_path(request.emotion_audio_path, expect_dir=False)

    emotion_vector = request.emotion_vector if request.emotion_mode == "vector" else None
    emotion_text = request.emotion_text.strip() if request.emotion_text else None
    infer_kwargs = {
        "spk_audio_prompt": str(reference_audio),
        "text": request.text,
        "output_path": str(output_path),
        "emo_audio_prompt": str(emotion_audio) if emotion_audio else None,
        "emo_alpha": request.emotion_weight if request.emotion_mode == "audio" else 1.0,
        "emo_vector": emotion_vector,
        "use_emo_text": request.emotion_mode == "text",
        "emo_text": emotion_text,
        "use_random": request.emotion_random if request.emotion_mode in {"vector", "text"} else False,
        "verbose": request.verbose,
    }
    supported_kwargs = _filter_supported_kwargs(model.infer, infer_kwargs)

    try:
        model.infer(**supported_kwargs)
    except TypeError:
        # Match the common IndexTTS2 signature while tolerating builds without verbose.
        fallback_kwargs = {
            "spk_audio_prompt": str(reference_audio),
            "text": request.text,
            "output_path": str(output_path),
        }
        for key in (
            "emo_audio_prompt",
            "emo_alpha",
            "emo_vector",
            "use_emo_text",
            "emo_text",
            "use_random",
        ):
            if key in supported_kwargs:
                fallback_kwargs[key] = supported_kwargs[key]
        model.infer(**fallback_kwargs)


def _resolve_voxcpm_model_id(raw_model_dir: str) -> str:
    value = raw_model_dir.strip() or DEFAULT_VOXCPM2_MODEL or "openbmb/VoxCPM2"
    path = Path(value).expanduser()
    if path.exists():
        if not path.is_dir():
            raise HTTPException(status_code=400, detail=f"VoxCPM2 model path is not a directory: {path}")
        return str(path.resolve())
    if re.match(r"^[\w.-]+/[\w.-]+$", value):
        return value
    raise HTTPException(status_code=400, detail=f"VoxCPM2 model directory does not exist: {path}")


class VoxCpmWorkerClient:
    def __init__(self, python_path: str, code_dir: Path | None) -> None:
        self.python_path = python_path
        self.code_dir = str(code_dir) if code_dir else None
        self.process: subprocess.Popen[str] | None = None
        self.responses: queue.Queue[dict[str, Any]] = queue.Queue()
        self.lock = threading.Lock()
        self.request_index = 0
        self.loaded_models = 0

    def _is_running(self) -> bool:
        return self.process is not None and self.process.poll() is None

    def _start(self) -> None:
        if self._is_running():
            return

        worker_path = APP_ROOT / "backend" / "voxcpm2_worker.py"
        if not worker_path.is_file():
            raise RuntimeError(f"Missing VoxCPM2 worker: {worker_path}")

        self.responses = queue.Queue()
        self.process = subprocess.Popen(
            [self.python_path, str(worker_path), "--serve"],
            cwd=str(APP_ROOT),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
            env={
                **os.environ,
                "PYTHONNOUSERSITE": os.environ.get("PYTHONNOUSERSITE", "1"),
                "PYTHONUTF8": "1",
                "PYTHONUNBUFFERED": "1",
            },
        )
        threading.Thread(target=self._read_stdout, args=(self.process, self.responses), daemon=True).start()
        threading.Thread(target=self._read_stderr, args=(self.process,), daemon=True).start()
        print(
            f"VoxCPM2 worker started: python={self.python_path}, code_dir={self.code_dir or '(default)'}",
            file=sys.stderr,
            flush=True,
        )

    def _read_stdout(
        self,
        process: subprocess.Popen[str],
        responses: queue.Queue[dict[str, Any]],
    ) -> None:
        if not process or not process.stdout:
            return

        for raw_line in process.stdout:
            line = raw_line.strip()
            if not line:
                continue
            try:
                parsed = json.loads(line)
            except json.JSONDecodeError:
                print(f"[VoxCPM2 stdout] {line}", file=sys.stderr, flush=True)
                continue
            if isinstance(parsed, dict):
                responses.put(parsed)

        responses.put({"ok": False, "error": "VoxCPM2 worker exited."})

    def _read_stderr(self, process: subprocess.Popen[str]) -> None:
        if not process or not process.stderr:
            return

        for raw_line in process.stderr:
            line = raw_line.strip()
            if line:
                print(f"[VoxCPM2] {line}", file=sys.stderr, flush=True)

    def _send(self, message: dict[str, Any]) -> None:
        if not self.process or not self.process.stdin:
            raise BrokenPipeError("VoxCPM2 worker stdin is not available.")
        self.process.stdin.write(json.dumps(message, ensure_ascii=False) + "\n")
        self.process.stdin.flush()

    def _wait_response(self, request_id: str, timeout_seconds: int) -> dict[str, Any]:
        deadline = time.monotonic() + timeout_seconds
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("VoxCPM2 generation timed out after 60 minutes.")

            try:
                response = self.responses.get(timeout=min(1, remaining))
            except queue.Empty:
                if not self._is_running():
                    raise RuntimeError("VoxCPM2 worker exited before returning a response.")
                continue

            response_id = response.get("id")
            if response_id not in {request_id, None}:
                continue
            if response_id is None and response.get("ok") is not False:
                continue
            return response

    def generate(self, payload: dict[str, Any], timeout_seconds: int = 60 * 60) -> dict[str, Any]:
        with self.lock:
            for attempt in range(2):
                self._start()
                self.request_index += 1
                request_id = f"{time.time_ns()}-{self.request_index}"

                try:
                    self._send({"id": request_id, "action": "generate", "payload": payload})
                    response = self._wait_response(request_id, timeout_seconds)
                except (BrokenPipeError, RuntimeError):
                    self.close(kill=True)
                    if attempt == 0:
                        continue
                    raise

                if not response.get("ok"):
                    raise RuntimeError(str(response.get("error") or "VoxCPM2 generation failed."))

                self.loaded_models = int(response.get("loaded_models") or self.loaded_models or 0)
                return response

        raise RuntimeError("VoxCPM2 worker did not return a response.")

    def close(self, *, kill: bool = False) -> None:
        process = self.process
        self.process = None
        if not process:
            return

        if process.poll() is None and not kill:
            try:
                if process.stdin:
                    process.stdin.write(json.dumps({"id": "shutdown", "action": "shutdown"}) + "\n")
                    process.stdin.flush()
                process.wait(timeout=5)
            except Exception:
                kill = True

        if process.poll() is None and kill:
            process.kill()


def _get_voxcpm_worker(python_path: str, code_dir: Path | None) -> VoxCpmWorkerClient:
    cache_key = (python_path, str(code_dir) if code_dir else None)
    with VOXCPM_WORKER_LOCK:
        worker = VOXCPM_WORKERS.get(cache_key)
        if worker is None:
            worker = VoxCpmWorkerClient(python_path, code_dir)
            VOXCPM_WORKERS[cache_key] = worker
        return worker


def _count_voxcpm_loaded_models() -> int:
    with VOXCPM_WORKER_LOCK:
        return sum(worker.loaded_models for worker in VOXCPM_WORKERS.values())


def _close_voxcpm_workers() -> None:
    with VOXCPM_WORKER_LOCK:
        workers = list(VOXCPM_WORKERS.values())
        VOXCPM_WORKERS.clear()
    for worker in workers:
        worker.close(kill=True)


def _run_voxcpm2(request: CloneRequest, output_path: Path) -> bool:
    worker_path = APP_ROOT / "backend" / "voxcpm2_worker.py"
    if not worker_path.is_file():
        raise HTTPException(status_code=500, detail=f"Missing VoxCPM2 worker: {worker_path}")

    python_path = request.voxcpm_python.strip() if request.voxcpm_python else sys.executable
    if python_path != "python" and not Path(python_path).expanduser().is_file():
        raise HTTPException(status_code=400, detail=f"VoxCPM2 Python does not exist: {python_path}")

    code_dir = None
    if request.voxcpm_code_dir:
        code_dir = _resolve_existing_path(request.voxcpm_code_dir, expect_dir=True)

    reference_audio = _resolve_optional_existing_file(request.reference_audio_path)
    prompt_text = request.voxcpm_prompt_text.strip() if request.voxcpm_prompt_text else ""
    if request.voxcpm_use_ultimate_clone:
        if not reference_audio:
            raise HTTPException(status_code=400, detail="VoxCPM2 Hi-Fi clone requires reference_audio_path.")
        if not prompt_text:
            raise HTTPException(status_code=400, detail="VoxCPM2 Hi-Fi clone requires voxcpm_prompt_text.")

    payload = {
        "model_id": _resolve_voxcpm_model_id(request.model_dir),
        "code_dir": str(code_dir) if code_dir else None,
        "text": request.text,
        "output_path": str(output_path),
        "reference_audio_path": str(reference_audio) if reference_audio else None,
        "style_prompt": request.voxcpm_style_prompt.strip() if request.voxcpm_style_prompt else "",
        "prompt_text": prompt_text,
        "use_ultimate_clone": request.voxcpm_use_ultimate_clone,
        "cfg_value": request.voxcpm_cfg_value,
        "inference_timesteps": request.voxcpm_inference_timesteps,
        "load_denoiser": request.voxcpm_load_denoiser,
    }

    try:
        worker = _get_voxcpm_worker(python_path, code_dir)
        response = worker.generate(payload)
        return bool(response.get("cached_model"))
    except TimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"VoxCPM2 generation failed: {exc}") from exc


def _mimo_api_key(request: CloneRequest) -> str:
    api_key = (
        (request.mimo_api_key or "").strip()
        or os.environ.get("MIMO_API_KEY", "").strip()
        or os.environ.get("XIAOMI_MIMO_API_KEY", "").strip()
    )
    if not api_key:
        raise HTTPException(status_code=400, detail="MiMo requires an API key.")
    return api_key


def _mimo_endpoint(base_url: str) -> str:
    value = (base_url or DEFAULT_MIMO_BASE_URL).strip().rstrip("/")
    if not value:
        value = DEFAULT_MIMO_BASE_URL
    if value.endswith("/chat/completions"):
        return value
    return f"{value}/chat/completions"


def _audio_data_url(file_path: Path) -> str:
    mime_type = mimetypes.guess_type(str(file_path))[0]
    suffix = file_path.suffix.lower()
    if suffix == ".wav":
        mime_type = "audio/wav"
    elif suffix == ".mp3":
        mime_type = "audio/mpeg"

    if mime_type not in {"audio/wav", "audio/mpeg", "audio/mp3"}:
        raise HTTPException(status_code=400, detail="MiMo voice clone reference must be a WAV or MP3 file.")

    encoded = base64.b64encode(file_path.read_bytes()).decode("ascii")
    if len(encoded) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="MiMo reference audio base64 is larger than 10 MB.")

    return f"data:{mime_type};base64,{encoded}"


def _extract_mimo_audio_chunk(payload: dict[str, Any]) -> bytes:
    for choice in payload.get("choices") or []:
        if not isinstance(choice, dict):
            continue
        for container_key in ("delta", "message"):
            container = choice.get(container_key)
            if not isinstance(container, dict):
                continue
            audio = container.get("audio")
            if isinstance(audio, dict) and audio.get("data"):
                return base64.b64decode(audio["data"])
    return b""


def _collect_mimo_audio(body: bytes) -> bytes:
    text = body.decode("utf-8", errors="replace").strip()
    chunks: list[bytes] = []

    if not text:
        return b""

    if text.startswith("{"):
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            parsed = None
        if isinstance(parsed, dict):
            chunk = _extract_mimo_audio_chunk(parsed)
            if chunk:
                chunks.append(chunk)
        return b"".join(chunks)

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if not data or data == "[DONE]":
            continue
        try:
            parsed = json.loads(data)
        except json.JSONDecodeError:
            continue
        chunk = _extract_mimo_audio_chunk(parsed)
        if chunk:
            chunks.append(chunk)

    return b"".join(chunks)


def _extract_mimo_audio(body: bytes) -> bytes:
    text = body.decode("utf-8", errors="replace").strip()
    if not text:
        return b""

    if text.startswith("{"):
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            return b""
        if isinstance(parsed, dict):
            return _extract_mimo_audio_chunk(parsed)

    return _collect_mimo_audio(body)


def _write_pcm16_wav(output_path: Path, pcm_bytes: bytes) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    stereo_frames = audioop.tostereo(pcm_bytes, 2, 1, 1)
    with wave.open(str(output_path), "wb") as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(24000)
        wav_file.writeframes(stereo_frames)


def _wav_bytes_to_stereo(wav_bytes: bytes) -> bytes:
    try:
        input_buffer = io.BytesIO(wav_bytes)
        with wave.open(input_buffer, "rb") as wav_file:
            if wav_file.getnchannels() != 1 or wav_file.getcomptype() != "NONE":
                return wav_bytes

            sample_width = wav_file.getsampwidth()
            sample_rate = wav_file.getframerate()
            frames = wav_file.readframes(wav_file.getnframes())
    except (OSError, wave.Error):
        return wav_bytes

    stereo_frames = audioop.tostereo(frames, sample_width, 1, 1)
    output_buffer = io.BytesIO()
    with wave.open(output_buffer, "wb") as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(sample_width)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(stereo_frames)

    return output_buffer.getvalue()


def _ensure_stereo_wav_file(output_path: Path) -> bool:
    try:
        original_bytes = output_path.read_bytes()
    except OSError:
        return False

    stereo_bytes = _wav_bytes_to_stereo(original_bytes)
    if stereo_bytes is original_bytes:
        return False

    output_path.write_bytes(stereo_bytes)
    return True


def _write_mimo_audio(output_path: Path, audio_bytes: bytes, audio_format: str) -> None:
    normalized_format = (audio_format or "wav").strip().lower()
    if normalized_format == "pcm16":
        _write_pcm16_wav(output_path, audio_bytes)
        return

    output_path.parent.mkdir(parents=True, exist_ok=True)
    if normalized_format == "wav":
        output_path.write_bytes(_wav_bytes_to_stereo(audio_bytes))
        return

    output_path.write_bytes(audio_bytes)


def _run_mimo(request: CloneRequest, output_path: Path) -> None:
    model = (request.mimo_model or DEFAULT_MIMO_MODEL).strip() or DEFAULT_MIMO_MODEL
    style_prompt = (request.mimo_style_prompt or "").strip()
    reference_audio = _resolve_optional_existing_file(request.reference_audio_path)
    api_key = _mimo_api_key(request)
    audio_format = request.mimo_audio_format

    audio: dict[str, Any] = {"format": audio_format}
    if "voiceclone" in model:
        if not reference_audio:
            raise HTTPException(status_code=400, detail="MiMo voice clone requires reference_audio_path.")
        audio["voice"] = _audio_data_url(reference_audio)
    elif "voicedesign" in model:
        if not style_prompt:
            raise HTTPException(status_code=400, detail="MiMo voice design requires mimo_style_prompt.")
    else:
        audio["voice"] = (request.mimo_voice or "mimo_default").strip() or "mimo_default"

    payload = {
        "model": model,
        "messages": [
            {"role": "user", "content": style_prompt},
            {"role": "assistant", "content": request.text},
        ],
        "audio": audio,
    }

    if audio_format == "pcm16":
        payload["stream"] = True

    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    http_request = urllib.request.Request(
        _mimo_endpoint(request.mimo_base_url),
        data=body,
        method="POST",
        headers={
            "api-key": api_key,
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "text/event-stream" if audio_format == "pcm16" else "application/json",
        },
    )

    try:
        with urllib.request.urlopen(http_request, timeout=request.mimo_timeout_seconds) as response:
            response_body = response.read()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace").strip() or exc.reason
        raise HTTPException(status_code=502, detail=f"MiMo API error: {detail[-3000:]}") from exc
    except urllib.error.URLError as exc:
        raise HTTPException(status_code=502, detail=f"Cannot reach MiMo API: {exc}") from exc

    audio_bytes = _extract_mimo_audio(response_body)
    if not audio_bytes:
        preview = response_body.decode("utf-8", errors="replace")[:1000]
        raise HTTPException(status_code=500, detail=f"MiMo returned no audio data. Response: {preview}")

    _write_mimo_audio(output_path, audio_bytes, audio_format)


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        ok=True,
        version=APP_VERSION,
        loaded_models=len(MODEL_CACHE) + _count_voxcpm_loaded_models(),
        data_dir=str(DEFAULT_DATA_DIR),
        output_dir=str(DEFAULT_OUTPUT_DIR),
    )


@app.get("/api/diagnostics")
def diagnostics() -> dict[str, Any]:
    with MODEL_LOCK:
        index_cache_keys = [list(key) for key in MODEL_CACHE.keys()]
    with VOXCPM_WORKER_LOCK:
        voxcpm_workers = [
            {
                "python": worker.python_path,
                "code_dir": worker.code_dir,
                "running": worker._is_running(),
                "loaded_models": worker.loaded_models,
            }
            for worker in VOXCPM_WORKERS.values()
        ]

    return {
        "ok": True,
        "version": APP_VERSION,
        "app_root": str(APP_ROOT),
        "data_dir": str(DEFAULT_DATA_DIR),
        "output_dir": str(DEFAULT_OUTPUT_DIR),
        "index_tts_root": str(DEFAULT_INDEX_TTS_ROOT),
        "hf_endpoint": os.environ.get("HF_ENDPOINT", ""),
        "hf_home": os.environ.get("HF_HOME", ""),
        "hf_hub_cache": os.environ.get("HF_HUB_CACHE", ""),
        "mimo_base_url": DEFAULT_MIMO_BASE_URL,
        "index_model_cache": index_cache_keys,
        "voxcpm_workers": voxcpm_workers,
    }


@app.post("/api/clone", response_model=CloneResponse)
def clone_voice(request: CloneRequest) -> CloneResponse:
    started_at = time.perf_counter()
    output_dir = (
        _resolve_existing_path(request.output_dir, expect_dir=True)
        if request.output_dir
        else DEFAULT_OUTPUT_DIR
    )
    output_dir.mkdir(parents=True, exist_ok=True)

    output_extension = "wav"
    if request.provider == "mimo" and request.mimo_audio_format in {"wav", "mp3"}:
        output_extension = request.mimo_audio_format
    output_path = output_dir / _safe_output_name(request.output_name, request.provider, output_extension)
    cached_model = False

    if request.provider == "voxcpm2":
        with INFER_LOCK:
            cached_model = _run_voxcpm2(request, output_path)
    elif request.provider == "mimo":
        with INFER_LOCK:
            _run_mimo(request, output_path)
    else:
        if not request.model_dir.strip():
            raise HTTPException(status_code=400, detail="IndexTTS2 requires model_dir.")
        if not request.reference_audio_path:
            raise HTTPException(status_code=400, detail="IndexTTS2 requires reference_audio_path.")

        code_dir = None
        if request.indextts_code_dir:
            code_dir = _resolve_existing_path(request.indextts_code_dir, expect_dir=True)

        model_dir, cfg_path = _resolve_model_dir(request.model_dir, code_dir)
        reference_audio = _resolve_existing_path(request.reference_audio_path, expect_dir=False)
        model, cached_model = _get_model(request, model_dir, cfg_path, code_dir)

        with INFER_LOCK:
            _infer(model, request, reference_audio, output_path)

    if not output_path.is_file():
        raise HTTPException(status_code=500, detail=f"{request.provider} finished but output file was not created: {output_path}")

    if output_path.suffix.lower() == ".wav":
        _ensure_stereo_wav_file(output_path)

    return CloneResponse(
        ok=True,
        output_path=str(output_path),
        elapsed_seconds=round(time.perf_counter() - started_at, 3),
        cached_model=cached_model,
    )


@app.post("/api/unload")
def unload_models() -> dict[str, bool]:
    with MODEL_LOCK:
        MODEL_CACHE.clear()
    _close_voxcpm_workers()
    return {"ok": True}


@app.on_event("shutdown")
def shutdown_workers() -> None:
    _close_voxcpm_workers()


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=os.environ.get("TTS_BACKEND_HOST", "127.0.0.1"),
        port=int(os.environ.get("TTS_BACKEND_PORT", "8765")),
        reload=False,
    )
