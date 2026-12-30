"""plan.py <script.json from record.py> <out.json> [who,who]: how each line is asked for: after which clip, with which breath."""
import json,sys,hashlib,re,os
from where import REFS; from words import norm
THROAT={'ivan':.88}    # who: a bigger person than their clip
SOUNDS={'Eau Rouge':'Oh Roozh','Blanchimont':'Blonsheemon','Bruxelles':'Broossell','Lacorte':'Lacortay','Slotemakerbocht':'Slotamahkerbokt','Gerlachbocht':'Gerlakbokt',
 'Hugenholtzbocht':'Hoogenholtsbokt','Tarzanbocht':'Tarzanbokt','Mastersbocht':'Mastersbokt','Pouhon':'Pooh-on','Verstappen':'Vurstappen'}   # what the model is shown for a name that it reads wrong
TURNS={'owen-talk':['owen-talk','owen-wry','owen-talk','owen-calm','owen-warm'],'walt-wry':['walt-wry','walt-talk','walt-warm'],'dominic-wry':['dominic-wry','dominic-talk'],
 'hanne-talk':['hanne-talk','hanne-wry'],'nuno-warm':['nuno-warm','nuno-talk'],'boss-m-talk':['boss-m-talk','boss-m-wry'],'boss-f-talk':['boss-f-talk','boss-f-wry'],'priya-talk':['priya-talk','priya-wry']}
# In a career nearly everything a person says has one delivery. They take turns between clips that are as easy as each other, or they would say it all alike.
WARMER={'walt':1.08}    # who: further from the likeliest way to say it
JOIN={'lead-talk':160,'lead-lively':165,'lead-excited':205,'lead-roar':205,'colour-talk':140,'colour-lively':145,'owen-calm':105,'owen-wry':105,'owen-warm':105,'owen-firm':110,'owen-joy':190,'owen-hot':180}   # Hz wherever a line is cut and another is put in
def h(j,n): return int(hashlib.sha1((j['text']+j['clip'].rsplit('-',1)[0]).encode()).hexdigest()[:8],16)%n
def put(text,tag,where):
    """A laugh goes between two sentences when there are two, or in front."""
    m=list(re.finditer(r'(?<=[.!?]) (?=[A-Z])',text))
    if where=='between' and m: k=m[-1].start(); return text[:k]+f' {tag} '+text[k+1:]
    return f'{tag} {text}'
def say(j):
    t,m=j['text'],j['mood']; n=len(t)
    if m=='laugh' and n>18: return put(t,'[laugh]' if h(j,3) else '[chuckle]','between')
    if m=='amused' and n>30 and h(j,3)==0: return put(t,'[chuckle]','between' if h(j,2) else 'front')
    if m in('sad','tired') and n>25 and h(j,5)<2: return put(t,'[sigh]','front')
    if m=='happy' and n>14 and h(j,5)==0: return put(t,'[laugh]','front')
    return t
def plan(J):
    out=[]
    for j in J:
        who=j['clip'].rsplit('-',1)[0]; f=REFS+(TURNS[j['clip']][h(j,len(TURNS[j['clip']]))] if j['pack'].startswith('talk') and j['clip'] in TURNS else j['clip'])+'.mp3'; o=dict(id=j['id'],text=j['text'],ipa=j['ipa'],ref=f,face=f,anchor=REFS+f'{who}-talk.mp3',seed=int(j['id'][:8],16)%90000+1)
        if say(j)!=j['text']: o['say']=say(j)
        if who in THROAT: o['throat']=THROAT[who]
        if j.get('cuts'): o.update(cuts=j['cuts'],join=JOIN[j['clip']],temp=.8); o.pop('say',None)
        if j['pack'].startswith(('names','at-','family')): o['names']=sum((norm(b) for b,k in zip(j['bits'],j['parts']) if k and len(j['bits'])>1 and len(b)<30),[])
        if who in WARMER and not j.get('cuts'): o['temp']=WARMER[who]
        for a,b in SOUNDS.items():
            if a in j['text']: o['say']=(o.get('say') or j['text']).replace(a,b)
        out.append(o)
    return out
if __name__=='__main__':
    J=json.load(open(sys.argv[1])); keep=sys.argv[3].split(',') if len(sys.argv)>3 else None; who=lambda j:j['clip'].rsplit('-',1)[0]; J=[j for j in J if not keep or who(j) in keep]; o=[{**x,'turn':keep.index(who(j)) if keep else 0} for x,j in zip(plan(J),J)]; json.dump(o,open(sys.argv[2],'w'),ensure_ascii=False,indent=0); print(len(o),sum('say' in x for x in o),'with a breath'); print([x['say'] for x in o if 'say' in x][:14]); print('missing clips',{x['ref'] for x in o if not os.path.exists(x['ref'])})
