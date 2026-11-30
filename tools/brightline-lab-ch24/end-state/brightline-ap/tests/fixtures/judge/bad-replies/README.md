# Three bad judge replies

Written by hand for the parser's tests. They are not recordings of a judge, and they need none: each is a
reply the parser must read as `unknown`.

| File | What is wrong with it |
| --- | --- |
| `missing-field.json` | No `explanation` |
| `fourth-verdict.json` | A verdict that is not `correct`, `incorrect` or `unknown` |
| `plain-text.txt` | No JSON at all |
