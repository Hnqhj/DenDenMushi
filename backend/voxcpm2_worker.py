from __future__ import annotations

import contextlib
import inspect
import json
import site
import sys
import traceback
from pathlib import Path
from typing import Any


def _disable_user_site_packages() -> None:
    try:
        user_site = site.getusersitepackages()
    except Exception:
        return

    if not user_site:
        return

    if isinstance(user_site, str):
        paths = [user_site]
    else:
        paths = list(user_site)

    sys.path[:] = [entry for entry in sys.path if entry not in paths]


_disable_user_site_packages()


def _load_request(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


def _with_style_prompt(text: str, style_prompt: str, *, use_hifi_clone: bool) -> str:
    style = (style_prompt or "").strip()
    if not style or use_hifi_clone:
        return text

    stripped = text.lstrip()
    if stripped.startswith("(") or stripped.startswith("\uff08"):
        return text

    return f"({style}){text}"


def _filter_supported_kwargs(callable_obj: Any, kwargs: dict[str, Any]) -> dict[str, Any]:
    try:
        signature = inspect.signature(callable_obj)
    except (TypeError, ValueError):
        return kwargs

    if any(param.kind == inspect.Parameter.VAR_KEYWORD for param in signature.parameters.values()):
        return kwargs

    return {key: value for key, value in kwargs.items() if key in signature.parameters}


def _to_numpy_audio(wav: Any) -> Any:
    if hasattr(wav, "detach"):
        return wav.detach().cpu().numpy()
    return wav


def _ensure_stereo_audio(wav: Any) -> Any:
    try:
        import numpy as np
    except Exception:
        return wav

    audio = np.asarray(_to_numpy_audio(wav))

    if audio.ndim == 1:
        return np.column_stack((audio, audio))

    if audio.ndim != 2:
        return audio

    if audio.shape[0] <= 4 and audio.shape[1] > audio.shape[0]:
        audio = audio.T

    if audio.shape[1] == 1:
        return np.repeat(audio, 2, axis=1)

    if audio.shape[1] > 2:
        return audio[:, :2]

    return audio


def _get_sample_rate(model: Any) -> int:
    tts_model = getattr(model, "tts_model", None)
    sample_rate = getattr(tts_model, "sample_rate", None)
    if sample_rate:
        return int(sample_rate)
    return 48000


def _load_model(VoxCPM: Any, model_id: str, load_denoiser: bool) -> Any:
    try:
        return VoxCPM.from_pretrained(model_id, load_denoiser=load_denoiser)
    except TypeError:
        try:
            return VoxCPM.from_pretrained(model_id)
        except TypeError:
            load_kwargs = _filter_supported_kwargs(
                VoxCPM.from_pretrained,
                {
                    "pretrained_model_name_or_path": model_id,
                    "load_denoiser": load_denoiser,
                },
            )
            return VoxCPM.from_pretrained(**load_kwargs)


class VoxCpmRuntime:
    def __init__(self, code_dir: str | None = None) -> None:
        if code_dir and code_dir not in sys.path:
            sys.path.insert(0, code_dir)

        try:
            import soundfile as sf
            from voxcpm import VoxCPM
        except Exception as exc:
            raise RuntimeError(
                "Cannot import VoxCPM dependencies. Install VoxCPM2 in the selected "
                f"Python environment first. Error: {exc}"
            ) from exc

        self._soundfile = sf
        self._voxcpm = VoxCPM
        self._model_cache: dict[tuple[str, bool], Any] = {}

    @property
    def loaded_models(self) -> int:
        return len(self._model_cache)

    def _get_model(self, model_id: str, load_denoiser: bool) -> tuple[Any, bool]:
        cache_key = (model_id, load_denoiser)
        cached = self._model_cache.get(cache_key)
        if cached is not None:
            return cached, True

        model = _load_model(self._voxcpm, model_id, load_denoiser)
        self._model_cache[cache_key] = model
        return model, False

    def generate(self, request: dict[str, Any]) -> dict[str, Any]:
        model_id = request["model_id"]
        output_path = Path(request["output_path"])
        output_path.parent.mkdir(parents=True, exist_ok=True)

        use_hifi_clone = bool(request.get("use_ultimate_clone"))
        reference_audio = request.get("reference_audio_path") or None
        prompt_text = (request.get("prompt_text") or "").strip() or None
        text = _with_style_prompt(
            request["text"],
            request.get("style_prompt") or "",
            use_hifi_clone=use_hifi_clone,
        )

        generate_kwargs = {
            "text": text,
            "cfg_value": float(request.get("cfg_value") or 2.0),
            "inference_timesteps": int(request.get("inference_timesteps") or 10),
        }

        if reference_audio:
            generate_kwargs["reference_wav_path"] = reference_audio
            if use_hifi_clone:
                if not prompt_text:
                    raise ValueError("Hi-Fi clone requires prompt_text.")
                generate_kwargs["prompt_wav_path"] = reference_audio
                generate_kwargs["prompt_text"] = prompt_text

        model, cached_model = self._get_model(model_id, bool(request.get("load_denoiser")))
        supported_generate_kwargs = _filter_supported_kwargs(model.generate, generate_kwargs)
        wav = model.generate(**supported_generate_kwargs)
        sample_rate = _get_sample_rate(model)
        self._soundfile.write(str(output_path), _ensure_stereo_audio(wav), sample_rate)

        return {
            "ok": True,
            "output_path": str(output_path),
            "cached_model": cached_model,
            "loaded_models": self.loaded_models,
            "sample_rate": sample_rate,
        }


def _run_once(request: dict[str, Any]) -> dict[str, Any]:
    runtime = VoxCpmRuntime(request.get("code_dir"))
    return runtime.generate(request)


def _write_response(response: dict[str, Any]) -> None:
    print(json.dumps(response, ensure_ascii=False), flush=True)


def serve() -> int:
    runtimes: dict[str, VoxCpmRuntime] = {}

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue

        try:
            message = json.loads(line)
            request_id = message.get("id")
            action = message.get("action")

            if action == "shutdown":
                _write_response({"id": request_id, "ok": True})
                return 0

            if action != "generate":
                raise ValueError(f"Unsupported worker action: {action}")

            payload = message.get("payload")
            if not isinstance(payload, dict):
                raise ValueError("Worker payload must be an object.")

            code_dir = payload.get("code_dir") or ""
            with contextlib.redirect_stdout(sys.stderr):
                runtime = runtimes.get(code_dir)
                if runtime is None:
                    runtime = VoxCpmRuntime(code_dir or None)
                    runtimes[code_dir] = runtime
                result = runtime.generate(payload)

            _write_response({"id": request_id, **result})
        except Exception as exc:
            print(traceback.format_exc(), file=sys.stderr, flush=True)
            _write_response({
                "id": locals().get("request_id", None),
                "ok": False,
                "error": str(exc),
            })

    return 0


def main() -> int:
    if len(sys.argv) == 2 and sys.argv[1] == "--serve":
        return serve()

    if len(sys.argv) != 2:
        print("Usage: voxcpm2_worker.py <request.json> | --serve", file=sys.stderr)
        return 2

    try:
        request = _load_request(Path(sys.argv[1]))
        with contextlib.redirect_stdout(sys.stderr):
            result = _run_once(request)
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(f"VoxCPM2 generation failed: {exc}", file=sys.stderr)
        return 5


if __name__ == "__main__":
    raise SystemExit(main())
