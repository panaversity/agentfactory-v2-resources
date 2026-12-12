// Lab 38, Task 2: the role manifest. One file per worker version puts the bricks together (38.1).
import { z } from "zod";

export const Manifest = z.object({
  worker: z.string().min(1),
  version: z.number().int().positive(),
  role_contract: z.string().min(1),
  skills: z.array(z.string().regex(/^[a-z0-9-]+@\d+$/)),
  tools: z.array(z.string()).min(1),
  memory_set: z.string().min(1),
  output: z.literal("ApResult@2"),
  budget: z.object({ turns: z.number().int().positive(), usd: z.number().positive() }),
  runtime: z.enum(["pi", "openai"]),
}).strict();
export type Manifest = z.infer<typeof Manifest>;
