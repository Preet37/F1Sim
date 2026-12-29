"""speak.py <jobs.json> <out dir>  (qw/bin/python): several takes of every line, listened to, and the best one kept with the place of every sound.
jobs: [{id, text, ipa, ref (mood), face (whose timbre, optional), seed, temp, takes, slow (words a second at most), fixed}]
<out>/<id>.npz: a, sr, phones, note. Skips what exists."""
import sys,json,os,time,subprocess,numpy as np,soundfile as sf,resource
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from turbo import Turbo,SR; import alive,align,words as W
from where import EAR_PYTHON,HERE
import ctypes; trim=ctypes.CDLL('libc.so.6').malloc_trim   # what a long line took is given back
class Ear:
    def __init__(s): s.p=subprocess.Popen([EAR_PYTHON,HERE+'/ear.py'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True); assert s.p.stdout.readline()=='ready\n'
    def __call__(s,ps): s.p.stdin.write(json.dumps(ps)+'\n'); s.p.stdin.flush(); return json.loads(s.p.stdout.readline())
def tidy(a,most=.72):
    """No silence at the ends, and nobody waits longer than `most` in the middle."""
    k=240; f=np.sqrt((a[:len(a)//k*k].reshape(-1,k)**2).mean(1)+1e-12); q=f<max(np.percentile(f,95)*.03,2e-4); on=np.flatnonzero(~q)
    if len(on)<5: return a[:0]
    lo,hi=max(0,on[0]-4),min(len(f),on[-1]+8); cut=[]; r=0
    for i in range(lo,hi):
        if q[i]: r+=1
        else:
            if r*k/SR>most: c=int(r-most*SR/k); m=i-r//2; cut.append(((m-c//2)*k,(m-c//2+c)*k))
            r=0
    b=a[lo*k:lo*k+0].copy(); at=lo*k; x=SR//100     # the two sides of what is taken out run into each other
    for s,e in cut+[(hi*k,None)]:
        n=a[at:s].copy()
        if len(b): w=np.linspace(0,1,x); n[:x]=n[:x]*w+b[-x:]*(1-w); b=b[:-x]
        b=np.concatenate([b,n]); at=e
    n=min(120,len(b)//4); b[:n]*=np.linspace(0,1,n); b[-n*4:]*=np.linspace(1,0,n*4); return b
def throat(a,k):
    """A bigger person: everything lower, and slower."""
    from scipy import signal
    return signal.resample_poly(a,1000,int(1000*k)).astype(np.float32)
def sound_text(t):
    for a,b in (('’',"'"),('“','"'),('”','"'),('…','...'),(' — ',', '),('—',', '),(' – ',', ')): t=t.replace(a,b)
    return t.strip()
def joins(j,a,A):
    """How far a line that will be cut up is, where it is cut, from the pitch everybody's cuts are made at. Semitones. And how sure its worst word is."""
    a16=alive.to16(a,SR); ph,d=A.align(a16,j['ipa']); f=alive.pitch(a16); f=12*np.log2(f/j['join']); off=[]
    for c in j['cuts']:
        for lo,hi in ((ph[c-1][2]-.22,ph[c-1][2]),(ph[c][1],ph[c][1]+.22)):
            q=f[max(0,int(lo*100)-4):max(0,int(hi*100)-4)]; q=q[np.isfinite(q)&(np.abs(q)<14)]
            if len(q)>3: off.append(abs(float(np.median(q))))
    return (float(np.mean(off)) if off else 0.),min(d['words'],default=0.)
def grade(j,r,bad,wrong,tail,like):
    """One number for a take. The words first, then who it is, then how alive."""
    s=alive.score(r)-1.1*min(wrong,4)-.8*(tail>0)-.7*len(bad)-2.5*max(0,.5-like)+.3*like
    if r.get('wps') and r['wps']>j.get('slow',5.2): s-=.5*(r['wps']-j.get('slow',5.2))
    if r['longest']>.88: s-=.6
    lo,hi=j.get('hz',(0,1e9)); s-=.12*max(0,12*np.log2(lo/r['hz']) if lo else 0,12*np.log2(r['hz']/hi) if hi<1e8 else 0)
    return float(s)
def main():
    jobs,out=sys.argv[1:3]; os.makedirs(out,exist_ok=True); tmp=out.rstrip('/')+'.takes'; os.makedirs(tmp,exist_ok=True); J=[j for j in json.load(open(jobs)) if not os.path.exists(f"{out}/{j['id']}.npz")]; print(len(J),'lines to say',flush=True)
    if not J: return
    N=int(os.environ.get('N','2')); T=Turbo(N); ear=Ear(); A=align.Aligner(N); R=int(os.environ.get('RENDER','3')); G=int(os.environ.get('GROUP','4')); t0=time.time(); c0=time.process_time(); sec=0; anchors={}; log=open(out.rstrip('/')+'.log','a')
    J.sort(key=lambda j:(j.get('turn',0),len(j['text'])//25))
    for at in range(0,len(J),G):
        g=J[at:at+G]; best={}
        for round_ in range(4):
            todo=[j for j in g if j['id'] not in best or best[j['id']]['wrong']>.45 or best[j['id']]['bad']]
            if not todo: break
            if round_==3: todo=[j for j in todo if j['id'] not in best or best[j['id']]['wrong']>=1 or best[j['id']]['bad']]
            if not todo: break
            K=j_takes=R+1; order=[(j,k) for j in todo for k in range(K)]
            toks=T.tokens([(sound_text(j.get('say') or j['text']),j['ref'],j.get('seed',1)*1000+round_*50+k,(j.get('temp',.98)+(.0,.1,-.1,.05)[k%4])*(1,.95,.85,.75)[round_],.95,1.2) for j,k in order])
            files=[]
            for j in todo:
                mine=[(k,t) for (q,k),t in zip(order,toks) if q is j and t and len(t)>4]; n=len(''.join(c for c in j['text'] if c.isalnum())); mine=[(k,t) for k,t in mine if .03*n<len(t)/25+.1 and len(t)/25<.135*n+1.6]   # nobody says letters that fast, or that slowly
                L=[alive_len for _,alive_len in ((k,len(t)) for k,t in mine)]
                for k,t in mine[:R]:
                    a=T.sound(t,j.get('face') or j['ref'],j.get('prompt',90)); a=tidy(throat(a,j['throat']) if j.get('throat') else a)
                    if len(a)<SR*.15: continue
                    p=f"{tmp}/{j['id']}-{round_}{k}.wav"; sf.write(p,a,SR); files.append((j,p,a))
            if not files: continue
            heard=ear([p for _,p,_ in files]+[r for r in {j.get('anchor') or j['ref'] for j,_,_ in files} if r not in anchors])
            for r,h in zip([r for r in {j.get('anchor') or j['ref'] for j,_,_ in files} if r not in anchors],heard[len(files):]): anchors[r]=np.array(h[1])
            for (j,p,a),(h,e) in zip(files,heard):
                r=alive.live(a,SR,len(W.norm(j['text']))); wr,tail=W.wrong(j['text'],h,j.get('names',())); bad=alive.broken(a,SR); like=float(np.array(e)@anchors[j.get('anchor') or j['ref']]); s=grade(j,r,bad,wr,tail,like)
                if j.get('cuts'): off,sure=joins(j,a,A); r['off']=off; s-=.22*max(0,off-1)+.12*max(0,-4-sure)
                if j['id'] not in best or s>best[j['id']]['s']: best[j['id']]=dict(s=s,wrong=wr,tail=tail,bad=bad,like=like,heard=h,r=r,a=a,take=p,round=round_)
            for _,p,_ in files: os.remove(p) if not os.environ.get('KEEP') else None
        for j in g:
            b=best.get(j['id'])
            if not b: print('NOTHING for',j['id'],j['text'],flush=True); continue
            ph,d=A.align(alive.to16(b['a'],SR),j['ipa']); note={**{k:b[k] for k in ('s','wrong','tail','bad','like','heard','round')},**b['r'],'doubt':d['doubt'],'worst':min(d['words'],default=0)}
            f=f"{out}/{j['id']}.npz"; np.savez(f+'.part.npz',a=(np.clip(b['a']/max(1e-6,np.abs(b['a']).max()),-1,1)*32767).astype('<i2'),top=float(np.abs(b['a']).max()),phones=json.dumps(ph),note=json.dumps(note)); os.replace(f+'.part.npz',f); sec+=len(b['a'])/SR
            trim(0); log.write(json.dumps(dict(id=j['id'],text=j['text'],**note))+'\n'); log.flush()
        if (at//G)%8==0 or at+G>=len(J): print(f"{min(at+G,len(J))}/{len(J)}  {sec:.0f} s of speech in {time.time()-t0:.0f} s, cpu {time.process_time()-c0:.0f}, {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6:.1f} GB",flush=True)
    print('SPOKEN',flush=True)
if __name__=='__main__': main()
