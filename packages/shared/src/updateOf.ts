import { z } from 'zod';

// The schema for a partial update, made from a model's create schema.
//
// The generated `*UpdateSchemaBase` is `create.partial()`. In zod 4 a field
// with a default still takes that default when it is left out of a partial
// object, so a PATCH that sent only `{ description }` also wrote every
// defaulted field back to its default: a project's kind went back to "repo".
// Here a field that is not sent stays unsent, so the update leaves it alone.
export function updateOf<T extends z.ZodObject>(create: T): ReturnType<T['partial']> {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(create.shape as Record<string, z.ZodType>))
    shape[key] = (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType;
  return z.object(shape).partial() as ReturnType<T['partial']>;
}
