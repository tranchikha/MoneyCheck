export interface MockR2Handle {
  bucket: R2Bucket;
  store: Map<string, { data: ArrayBuffer; contentType: string }>;
}

export function createMockR2(): MockR2Handle {
  const store = new Map<string, { data: ArrayBuffer; contentType: string }>();
  const bucket = {
    put: async (key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }) => {
      store.set(key, { data: value, contentType: opts?.httpMetadata?.contentType ?? 'application/octet-stream' });
      return { key };
    },
    get: async (key: string) => {
      const item = store.get(key);
      return item ? { body: item.data, httpMetadata: { contentType: item.contentType } } : null;
    },
    list: async (opts?: { prefix?: string }) => ({
      objects: [...store.keys()]
        .filter((k) => !opts?.prefix || k.startsWith(opts.prefix))
        .map((key) => ({ key })),
      truncated: false,
    }),
    delete: async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
  } as unknown as R2Bucket;
  return { bucket, store };
}
