export function basenameOf(p: string): string {
  const norm = p.replace(/\\/g, '/')
  const i = norm.lastIndexOf('/')
  return i === -1 ? norm : norm.slice(i + 1)
}

export function dirnameOf(p: string): string {
  const norm = p.replace(/\\/g, '/')
  const i = norm.lastIndexOf('/')
  return i === -1 ? '' : norm.slice(0, i)
}

export function joinPath(...parts: string[]): string {
  return parts
    .map((p) => p.replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter(Boolean)
    .join('/')
}
