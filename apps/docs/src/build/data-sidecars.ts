import fsPromises from "node:fs/promises"
import path from "node:path"
export async function removeDataSidecars(
  dir: string,
  suffix: ".png.data" | ".md.data",
): Promise<void> {
  let entries: import("node:fs").Dirent[]
  try {
    entries = await fsPromises.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return
    throw error
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await removeDataSidecars(fullPath, suffix)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(suffix)) {
      await fsPromises.rm(fullPath, { force: true })
    }
  }
}
