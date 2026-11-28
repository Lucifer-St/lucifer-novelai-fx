export function normalizePhrases(value,names) {
  if (/[:"|{}*]/.test(value) || /\b(?:and|or|not)\b/i.test(value)) return value.trim();
  const parts = value.match(/(?:\([^()]*\)|[^,，(]|\((?![^()]*\)))+/g) || [];
  return parts.flatMap(part => {
    const words = part.trim().split(/\s+/);
    const tags = [];
    for (let start=0; start<words.length;) {
      let end=words.length;
      while (end>start+1 && !names.has(words.slice(start,end).join('_').replace(/^[-~]/,'').toLowerCase())) end--;
      tags.push(words.slice(start,end).join('_'));
      start=end;
    }
    return tags;
  }).filter(Boolean).join(' ');
}
