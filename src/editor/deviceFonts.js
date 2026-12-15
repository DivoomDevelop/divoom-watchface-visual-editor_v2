// The device catalog is authoritative even when the PC has extra preview fonts.
export function fontCatalog(rows) {
  const fonts = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = Number(row?.id ?? row?.ID);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    fonts.set(id, {id, type:Number(row.type ?? row.Type ?? 1), name:row.name ?? row.Name ?? ""});
  }
  return fonts;
}

export function defaultTextFont(fonts) {
  if (fonts.get(126)?.type === 1) return 126;
  for (const font of fonts.values()) if (font.type === 1) return font.id;
  return fonts.keys().next().value ?? 126;
}

export function invalidFontLayer(items, fonts, usesFont) {
  return items.findIndex(item => usesFont(item) && !fonts.has(Number(item.font)));
}
