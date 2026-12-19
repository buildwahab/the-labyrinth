"""Write steering/actions from the same 60 Hz QA run used in tests/adventure.mjs.
Only user inputs and event times are replayed; no recorded world or player poses."""
from pathlib import Path
from subprocess import run
import os
os.environ.setdefault('TAPE','tests/new-inputs.json')
run(['node','tests/adventure.mjs','story','--trace'],check=True)
