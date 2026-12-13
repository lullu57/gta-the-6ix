# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0"]
# ///
"""read the bay area from the northern california osm extract."""

import sys
from pathlib import Path

import coordinates

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from editions.survey import filter_source

if __name__ == "__main__":
    filter_source(sys.argv[1], Path(sys.argv[2]), coordinates)
