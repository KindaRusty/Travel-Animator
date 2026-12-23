// Files of the version without a server, kept in the browser's private storage (OPFS).
// Paths look like "projects/<id>/media/<file>".
const root = () => navigator.storage.getDirectory();
const missing = e => e.name === 'NotFoundError' || e.name === 'TypeMismatchError';

async function folder(parts, create) {
  let dir = await root();
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return dir;
}
const split = path => {
  const parts = path.split('/');
  return [parts, parts.pop()];
};
/** The file, or null. */
export async function read(path) {
  const [dir, name] = split(path);
  try {
    return await (await (await folder(dir)).getFileHandle(name)).getFile();
  } catch (e) {
    if (missing(e)) return null;
    throw e;
  }
}
/** Writes a whole file; the old content stays until the new one is complete. */
export async function write(path, data) {
  const [dir, name] = split(path),
    out = await (await (await folder(dir, true)).getFileHandle(name, { create: true })).createWritable();
  try {
    await out.write(data);
    await out.close();
  } catch (e) {
    await out.abort().catch(() => {});
    throw e;
  }
}
export async function remove(path) {
  const [dir, name] = split(path);
  try {
    await (await folder(dir)).removeEntry(name, { recursive: true });
  } catch (e) {
    if (!missing(e)) throw e;
  }
}
/** Names in a folder: { name, isFolder }; an absent folder is empty. */
export async function list(path) {
  const out = [];
  try {
    for await (const [name, h] of (await folder(path.split('/'))).entries())
      out.push({ name, isFolder: h.kind === 'directory' });
  } catch (e) {
    if (!missing(e)) throw e;
  }
  return out;
}
