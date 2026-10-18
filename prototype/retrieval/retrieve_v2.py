"""Title-aware lexical heuristic; development experiment, not a model."""
import collections
import math
from retrieve import tokens


def retrieve(query, rows, limit=3):
    if not isinstance(query, str) or not query.strip():
        raise ValueError('empty or non-string question')
    if len(query) > 2000:
        raise ValueError('question exceeds 2000 characters')
    if type(limit) is not int or not 1 <= limit <= 25:
        raise ValueError('limit must be an integer from 1 to 25')
    if len(rows) > 256:
        raise ValueError('corpus exceeds 256 records')
    q = set(tokens(query))
    titles = [set(tokens(r['question'])) for r in rows]
    bodies = [set(tokens(r['evidence'])) for r in rows]
    df = collections.Counter(t for title, body in zip(titles, bodies) for t in title | body)
    weights = {t: math.log(1 + len(rows)/(1 + df[t])) for t in q}
    results = []
    for row, title, body in zip(rows, titles, bodies):
        # Fixed heuristic: prioritize question headings; do not reward repetition.
        title_score = sum(weights[t] for t in q & title) / math.sqrt(max(1, len(title)))
        body_score = sum(weights[t] for t in q & body) / math.sqrt(max(1, len(body)))
        score = 2 * title_score + body_score
        if score > 0:
            results.append({**row, 'score': round(score, 6)})
    return sorted(results, key=lambda r: (-r['score'], r['url']))[:limit]
