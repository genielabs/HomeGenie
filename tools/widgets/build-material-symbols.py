"""Refresh the shared widget symbol list from app fonts. Requires fonttools[woff]."""
from fontTools.ttLib import TTFont
import re
from pathlib import Path
def names(f):
 font=TTFont(f)
 chars={v:chr(k) for k,v in font.getBestCmap().items() if 32<=k<=126}
 out=set()
 for lookup in font['GSUB'].table.LookupList.Lookup:
  for sub in lookup.SubTable:
   for first,links in getattr(getattr(sub,'ExtSubTable',sub),'ligatures',{}).items():
    for lig in links:
     s=''.join(chars.get(g,'?') for g in [first,*lig.Component])
     if re.fullmatch('[a-z0-9_]+',s):out.add(s)
 return out

def main():
 root=Path(__file__).resolve().parents[2]/'assets/build/all'
 variants=[]
 for style in ('outlined','rounded','sharp'):
  font,=(root/'app').glob('material-symbols-'+style+'.*.woff2')
  variants.append(names(font))
 if not variants[0] or not all(v==variants[0] for v in variants):
  raise ValueError('Check the three Material Symbols font versions before updating the catalog.')
 (root/'data/ai/material-symbols.txt').write_bytes(('\n'.join(sorted(variants[0]))+'\n').encode('ascii'))
if __name__=='__main__':
 main()
