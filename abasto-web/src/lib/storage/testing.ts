/** Test helper: runs with object storage unconfigured, then restores the env. */
export async function withoutStorageEnv<T>(run: () => Promise<T>): Promise<T> {
  const saved = Object.entries(process.env).filter(([name]) =>
    name.startsWith('S3_'),
  )
  for (const [name] of saved) delete process.env[name]
  try {
    return await run()
  } finally {
    Object.assign(process.env, Object.fromEntries(saved))
  }
}
