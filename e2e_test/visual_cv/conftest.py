import subprocess
import shutil
import os
from pathlib import Path

import pytest

from shared.config import wait_for_ready
from shared.reset import reset_state

HERE = Path(__file__).parent


@pytest.fixture(scope="session", autouse=True)
def ready_server():
    wait_for_ready()


@pytest.fixture(autouse=True)
def clean_state():
    reset_state()


@pytest.fixture
def capture(tmp_path):
    def run(name="capture.png", no_reset=False):
        output = tmp_path / name
        command = ["node", str(HERE / "capture.mjs"), str(output)]
        if no_reset:
            command.append("--no-reset")
        subprocess.run(command, check=True)
        evidence = Path(os.environ.get("VISUAL_EVIDENCE_DIR", "test-results/visual-cv"))
        evidence.mkdir(parents=True, exist_ok=True)
        shutil.copy2(output, evidence / name)
        return output

    return run
