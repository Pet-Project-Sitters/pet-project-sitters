// The form offers independent choices. The enrollment API stores one mode.
export const formatsByMode = {
  online: ['online'],
  in_person: ['in_person'],
  open: ['online', 'in_person'],
};

export function enrollmentFor(formats, placeId) {
  const selected = new Set(formats);
  for (const [mode, values] of Object.entries(formatsByMode)) {
    if (values.length !== selected.size || !values.every(value => selected.has(value))) continue;
    if (!selected.has('in_person')) return { mode };
    return placeId ? { mode, placeId } : null;
  }
  return null;
}
