"""Compares two folders of pictures from shoot.cjs.
Use: python compare.py <approved> <result> <report folder>     (needs: pip install pillow)
A still passes when at most 1% of its pixels clearly differ. "motion-*" pictures are judged by eye."""
import sys,os
from PIL import Image,ImageChops
a,b,o=sys.argv[1:4];os.makedirs(o,exist_ok=True);bad=0
for f in sorted(x for x in os.listdir(a) if x.endswith(('.png','.webp')) and not x.startswith('app-')):
    g=os.path.join(b,f.rsplit('.',1)[0]+'.png')
    if not os.path.exists(g):print('MISSING',f);bad+=1;continue
    x,y=Image.open(os.path.join(a,f)).convert('RGB'),Image.open(g).convert('RGB')
    if x.size!=y.size:print('SIZE DIFFERS',f,x.size,y.size);bad+=1;continue
    d=ImageChops.difference(x,y).convert('L');h=d.histogram();p=sum(h[41:])/sum(h)*100;mv=f.startswith('motion')
    s='LOOK  ' if mv else 'PASS  ' if p<=1 else 'DIFFER';bad+=s=='DIFFER';print(s,f'{p:6.2f}%',f,d.point(lambda v:255*(v>40)).getbbox() if p>.5 else '')
    if mv or p>1:
        c=Image.new('RGB',(x.width*2+20,x.height),'#ff00aa');c.paste(x,(0,0));c.paste(y,(x.width+20,0));c.save(os.path.join(o,f.rsplit('.',1)[0]+'.jpg'),quality=85)
print('Not passed:',bad);sys.exit(bad>0)
