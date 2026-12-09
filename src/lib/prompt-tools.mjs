import {convertPrompt} from './prompt-convert.mjs';

export const PROMPT_TOKEN_BUDGET=512;

/** Lightweight local approximation of NovelAI T5/SentencePiece token usage (display-only). */
export function estimatePromptTokens(input=''){
  const text=String(input||'').trim();
  if(!text)return {tokens:0,budget:PROMPT_TOKEN_BUDGET,level:'ok'};
  let tokens=0;
  const matcher=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[A-Za-z0-9]+|::|[^\s]/gu;
  for(const match of text.matchAll(matcher)){
    const part=match[0];
    if(/^[A-Za-z0-9]+$/.test(part)){
      tokens+=part.length<=6?1:Math.ceil(part.length/5);
    }else{
      tokens+=1;
    }
  }
  const level=tokens>PROMPT_TOKEN_BUDGET?'over':tokens>=420?'warn':'ok';
  return {tokens,budget:PROMPT_TOKEN_BUDGET,level};
}

function isTextDirectiveLine(line){
  return /^\s*Text\s*:/i.test(line);
}

/** Normalize redundant commas/spaces while preserving newlines, weights and Text: lines. */
export function cleanPromptText(input=''){
  const text=String(input||'');
  if(!text.trim())return text;
  const lines=text.split(/\r?\n/);
  return lines.map(line=>{
    if(isTextDirectiveLine(line))return line.trimEnd();
    if(!line.trim())return '';
    return line
      .replace(/，/g,', ')
      .replace(/\s*,\s*/g,', ')
      .replace(/(?:,\s*){2,}/g,', ')
      .replace(/^[,\s]+|[,\s]+$/g,'')
      .replace(/[ \t]{2,}/g,' ');
  }).join('\n').replace(/\n{3,}/g,'\n\n');
}

/** Remove duplicate comma-separated tags (case-insensitive) while preserving order and Text: lines. */
export function dedupePromptTags(input=''){
  const text=String(input||'');
  if(!text.trim())return text;
  const seen=new Set();
  const lines=text.split(/\r?\n/);
  return lines.map(line=>{
    if(isTextDirectiveLine(line)||!line.trim())return line;
    const kept=[];
    for(const raw of line.split(',')){
      const tag=raw.trim();
      if(!tag)continue;
      const key=tag.toLowerCase().replace(/\s+/g,' ');
      if(seen.has(key))continue;
      seen.add(key);
      kept.push(tag);
    }
    return kept.join(', ');
  }).join('\n');
}

/** Convert balanced {emphasis} and [weakening] spans to explicit NovelAI numeric weights. */
export function bracketsToNumericWeights(input=''){
  const text=String(input||'');
  if(!/[{}\[\]]/.test(text))return text;
  let out=text;
  // Iteratively convert balanced innermost-to-outermost uniform bracket wraps (e.g. {{{tag}}} -> 1.16::tag::).
  const replaceBalanced=(source,open,close,factor)=>{
    let result='';
    let i=0;
    while(i<source.length){
      if(source[i]!==open){result+=source[i++];continue;}
      let depth=0;
      let j=i;
      while(j<source.length&&source[j]===open){depth++;j++;}
      // Find matching closing run at the same depth with no mismatched nested opposite brackets.
      let level=depth;
      let k=j;
      let nestedSame=false;
      while(k<source.length&&level>0){
        if(source[k]===open){level++;nestedSame=true;}
        else if(source[k]===close)level--;
        if(level>0)k++;
      }
      if(level!==0||nestedSame){
        result+=source[i++];
        continue;
      }
      // Ensure the closing side is contiguous `depth` close chars.
      const contentEnd=k-depth+1;
      const closingSlice=source.slice(contentEnd,k+1);
      if(closingSlice!==close.repeat(depth)){
        result+=source[i++];
        continue;
      }
      const inner=source.slice(j,contentEnd);
      if(!inner.trim()||inner.includes('::')){
        result+=source.slice(i,k+1);
        i=k+1;
        continue;
      }
      const weight=Math.round(Math.pow(factor,depth)*100)/100;
      result+=`${weight}::${inner}::`;
      i=k+1;
    }
    return result;
  };
  out=replaceBalanced(out,'{','}',1.05);
  out=replaceBalanced(out,'[',']',1/1.05);
  return out;
}

/** Convert SD/A1111 (tag:1.2) emphasis syntax to NovelAI numeric syntax. */
export function convertSdToNovelAI(input=''){
  const text=String(input||'');
  if(!text.trim())return text;
  return convertPrompt(text,'sd').positive;
}
