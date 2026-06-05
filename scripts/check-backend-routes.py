from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app import diagnostics, health


def main() -> int:
    health_payload = health().model_dump()
    diagnostics_payload = diagnostics()

    assert health_payload["ok"] is True
    assert health_payload["version"]
    assert isinstance(health_payload["loaded_models"], int)
    assert diagnostics_payload["ok"] is True
    assert diagnostics_payload["version"] == health_payload["version"]

    print(
        "Backend routes ok: "
        f"version={health_payload['version']} loaded_models={health_payload['loaded_models']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
