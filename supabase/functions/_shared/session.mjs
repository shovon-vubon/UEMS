import { z } from "zod";
export const credentials = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,48}$/),
  password: z.string().min(1).max(128),
});
