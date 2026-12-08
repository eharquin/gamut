/** What a folder holds, under its name in its menu: “3 rows, 1 folder”, or “Empty”. */
export function folderContentsText({ rows, folders }: Readonly<{ rows: number; folders: number }>): string {
  const parts = [
    ...(rows > 0 ? [`${rows} ${rows === 1 ? 'row' : 'rows'}`] : []),
    ...(folders > 0 ? [`${folders} ${folders === 1 ? 'folder' : 'folders'}`] : []),
  ]
  return parts.length > 0 ? parts.join(', ') : 'Empty'
}
