"""Whether two sentences are the same words."""
import re
ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TENS=' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
def num(n):
    n=int(n)
    if n<20: return ONES[n]
    if n<100: return TENS[n//10]+(' '+ONES[n%10] if n%10 else '')
    if n<1000: return ONES[n//100]+' hundred'+(' '+num(n%100) if n%100 else '')
    if n%1000==0 or n<1900 or 2000<=n<2010: return num(n//1000)+' thousand'+(' '+num(n%1000) if n%1000 else '')
    return num(n//100)+' '+num(n%100)
NTH={'one':'first','two':'second','three':'third','five':'fifth','eight':'eighth','nine':'ninth','twelve':'twelfth'}
def nth(t):
    *a,z=t.split(); return ' '.join([*a,NTH.get(z) or (z[:-1]+'ieth' if z.endswith('y') else z+'th')])
SAME={'okay':'ok','alright':'all right','ill':'i will','im':'i am','its':'it is','thats':'that is','dont':'do not','cant':'cannot','wont':'will not','youre':'you are','theyre':'they are','hes':'he is','shes':'she is','ive':'i have','youve':'you have','weve':'we have','were':'were','didnt':'did not','isnt':'is not','couldnt':'could not','wouldnt':'would not','theres':'there is','whats':'what is','lets':'let us','havent':'have not','hasnt':'has not','wasnt':'was not','doesnt':'does not','id':'i would','youll':'you will','well':'well','theyll':'they will','mr':'mister','metre':'meter','metres':'meters','tyre':'tire','tyres':'tires','grey':'gray','colour':'color','favourite':'favorite','per cent':'percent','can not':'cannot','mum':'mom','kerb':'curb','kerbs':'curbs','cheque':'check','buy':'by','bye':'by','write':'right','knew':'new','hear':'here','too':'to','two':'to','one':'won','brakes':'breaks','brake':'break'}
def norm(t):
    t=re.sub(r'[\[(*].*?[\])*]',' ',t.lower()).replace('’',"'").replace("'",''); t=re.sub(r'\bp ?(\d+)\b',r'p \1',t); t=re.sub(r'£(\d+)',r'\1 pounds',t); t=re.sub(r'(\d+)%',r'\1 percent',t); t=re.sub(r'(\d),(\d{3})',r'\1\2',t); t=re.sub(r'(\d+)\.(\d+)',lambda m:num(m[1])+' point '+' '.join(ONES[int(c)] for c in m[2]),t); t=re.sub(r'(\d+)(st|nd|rd|th)\b',lambda m:nth(num(m[1][:6])),t); t=re.sub(r'\d+',lambda m:num(m[0][:6]),t)
    return ' '.join(SAME.get(w,w) for w in re.findall(r'[a-zà-ÿ]+',t)).split()
def close(a,b):
    if a==b: return 0.
    if a.replace('z','s')==b.replace('z','s') or a in(b+'s',b+'ed') or b in(a+'s',): return .5 if a.replace('z','s')!=b.replace('z','s') else 0.
    p=list(range(len(b)+1))
    for i,x in enumerate(a):
        q=[i+1]
        for j,y in enumerate(b): q.append(min(p[j+1]+1,q[j]+1,p[j]+(x!=y)))
        p=q
    return min(1.,p[-1]/max(len(a),len(b))*1.3)
def names(t):
    """Words with a capital inside a sentence: the ear spells those as it likes, so near is right."""
    return {x for m in re.finditer(r"(?<=[a-z,;:] )[A-Z][a-zà-ÿ]+(?:'s)?",t) for x in norm(m[0])}|NAMES
NAMES=set('hanne walt nuno teo niall ivan kestrel dominic rory ruth owen whitfield okonkwo marguerite morag sumi dele anselm tomasz priya joss vale'.split())
def wrong(said,heard,also=()):
    """The same, for an ear that cannot spell: `your` and `you're` sound alike."""
    return min((differ(said,h,also) for h in {heard,re.sub(r'\b([Yy])our\b',r"\1ou are",heard)}))
def differ(said,heard,also=()):
    """Words that are wrong, missing or extra, and how many at the very end nobody wrote."""
    a,b=norm(said),norm(heard); N=names(said); X=set(also); A,B=''.join(a),''.join(b)
    if A==B: return 0.,0
    p=list(range(len(b)+1))
    for i,x in enumerate(a):
        q=[i+1.]
        for j,y in enumerate(b): q.append(min(p[j+1]+1,q[j]+1,p[j]+(.15 if x in X and x!=y else close(x,y)*(.35 if x in N and close(x,y)<.9 else 1))))
        p=q
    tail=len(b)-min(range(len(b)+1),key=lambda j:p[j])
    return p[-1],tail
if __name__=='__main__':
    for a,b in (("You're P eight, 1.4 back","You are P8, one point four back."),("It is only the collarbone.","It's only the color bone. Thank you."),("Yellow flags.","Yellow flags!")): print(norm(a),norm(b),wrong(a,b))
