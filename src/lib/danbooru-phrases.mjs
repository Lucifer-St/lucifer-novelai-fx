export function normalizePhrases(value,names) {
  if (/[:"|{}*]/.test(value) || /\b(?:and|or|not)\b/i.test(value)) return value.trim();
  const parts = value.match(/(?:\([^()]*\)|[^,，(]|\((?![^()]*\)))+/g) || [];
  return parts.flatMap(part => {
    const words = part.trim().split(/\s+/);
    const tags = [];
    for (let start=0; start<words.length;) {
      let end=words.length;
      while(end>start+1){
        const span=words.slice(start,end);
        const compound=span.join('_').replace(/^[-~]/,'').toLowerCase();
        // Native whitespace means AND whenever every word already names a tag.
        const independent=span.every(word=>names.has(word.replace(/^[-~]/,'').toLowerCase()));
        if(!independent && !span.slice(1).some(word=>/^[-~]/.test(word)) && names.has(compound))break;
        end--;
      }
      tags.push(words.slice(start,end).join('_'));
      start=end;
    }
    return tags;
  }).filter(Boolean).join(' ');
}

// Keep the user's separators visible while converting recognized tag names to underscores.
export function formatDanbooruInput(value,names){
 const text=value.trim();
 if(/[:"|{}*]/.test(text)||/\b(?:and|or|not)\b/i.test(text))return text;
 let start=0,depth=0,output='';
 const format=part=>part.replace(/\S(?:[\s\S]*\S)?/,phrase=>normalizePhrases(phrase,names));
 for(let i=0;i<text.length;i++){
  if(text[i]==='(')depth++;
  else if(text[i]===')')depth=Math.max(0,depth-1);
  else if(!depth&&(text[i]===','||text[i]==='，')){
   output+=format(text.slice(start,i))+text[i];
   start=i+1;
  }
 }
 return output+format(text.slice(start));
}
