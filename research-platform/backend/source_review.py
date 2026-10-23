"""Read-only supplementary source research, separate from frozen analysis records."""
from copy import deepcopy
import hashlib
import json
from pathlib import Path
from .contracts import canonical_json

_REVIEWS = json.loads(Path(__file__).with_name("source_review_data.json").read_text())

def source_review(case):
    review = _REVIEWS.get(case["id"])
    if review is None:
        return None
    digest = hashlib.sha256(canonical_json(case).encode("utf-8")).hexdigest()
    if digest != review["caseSha256"]:
        return None
    return deepcopy(review)
