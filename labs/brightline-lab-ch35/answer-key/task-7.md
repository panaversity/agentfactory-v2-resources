# Task 7. Port one route (optional)

The registry row is in `answer-key/task7/0006_openai.sql`. Add it as a migration and list it in `src/migrations.ts`. Then let the routing test read the OpenAI answers too:

```ts
import base from "../fixtures/platform/answers.json";
import openai from "../fixtures/platform/openai-answers.json";
const recorded = { ...base, answers: { ...base.answers, [openai.model]: openai.answers } };
```

Use the exact model name and price from OpenAI's price list; the lab calls the model `openai-small` and uses the lab's price, $0.05 in and $0.40 out per million tokens.

**What happens (we ran it):** Lahore Foods' judge moves to `openai-small` (7/8, $0.0010 a call against Haiku's $0.0017). But Acme's extraction and judge move too, because the model is in the US and cheaper. Four router tests and the routing test fail, because they pin Acme's routes to Haiku. The month falls to $1.45 for Acme and $1.41 for Lahore Foods.

That is the lesson. The registry is shared, so a "one-line change" moves every route the new model qualifies for. Either accept it, and update the tests and the report with the new routes, or add a rule to the spec (such as a per-tenant list of allowed providers) so that only Lahore Foods' judge moves. Both are fine. Changing the tests without writing down why is not.

The `answer-key/` files named here are in `brightline-lab-ch35-answer-key.zip`. Unzip it inside your lab folder.
