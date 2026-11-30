const managed = /^\/api\/v1\/public\/media\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/i;
const legacy = /^\/results\/[a-z0-9/_-]+\.(webp|jpe?g|png)$/i;
export const outcomeImage = (value: string | null): value is string => Boolean(value && (managed.test(value) || legacy.test(value)));
export const revocableImage = (value: string) => managed.test(value);
