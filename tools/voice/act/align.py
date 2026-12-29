"""Where every sound of a line is, and how sure a listener is that it was said. wav2vec2 that hears phonemes, forced along the line's own IPA."""
import json,numpy as np,onnxruntime as ort
from where import PHONES,WORK
SWAP={'ʧ':'tʃ','ʤ':'dʒ','ɝ':'ɜː','ʍ':'w','g':'ɡ','ᵻ':'ɪ','ɒ':'ɑː','eə':'ɛ','ɔː':'ɔː','əʊ':'oʊ','ʔ':'t','R':'ɹ'}
STOP=' .,!?;:—…"“”()'; MARK='ˈˌː'
LONG={**{c:1.7 for c in ('iː','uː','ɑː','ɔː','ɜː','eɪ','aɪ','ɔɪ','aʊ','oʊ','əʊ')},**{c:1.2 for c in 'æɒʌɛaɔsʃfθz'},**{c:.7 for c in 'tdkɡpbɾəɐ'}}
class Aligner:
    def __init__(s,threads=2,path=WORK+'m/align.onnx'):
        s.vocab=json.load(open(PHONES+'vocab.json')); s.blank=s.vocab['<pad>']; o=ort.SessionOptions(); o.intra_op_num_threads=threads; o.enable_cpu_mem_arena=False; o.add_session_config_entry('session.intra_op.allow_spinning','0')
        s.net=ort.InferenceSession(path,o,providers=['CPUExecutionProvider']); s.inp=s.net.get_inputs()[0].name; s.unknown={}
    def units(s,ipa):
        """[(token or None for a stop, first char, last char)] over the string."""
        out=[]; i=0; n=len(ipa); plain=[(k,c) for k,c in enumerate(ipa) if c not in 'ˈˌ']; j=0
        while j<len(plain):
            k,c=plain[j]
            if c in STOP: out.append((None,k,k)); j+=1; continue
            for w in (3,2,1):
                t=''.join(c for _,c in plain[j:j+w]); t2=t if t in s.vocab and t not in ('ɒ',) else SWAP.get(t)
                if len(t)==w and t2 in s.vocab and not(w==3): break
            else:
                if c!='ː': s.unknown[c]=s.unknown.get(c,0)+1
                elif out: out[-1]=(*out[-1][:2],k)
                j+=1; continue
            out.append((t2,k,plain[j+w-1][0])); j+=w
        return out
    def hear(s,a16):
        x=np.asarray(a16,np.float32); x=np.concatenate([np.zeros(1600,np.float32),x,np.zeros(1600,np.float32)]); z=(x-x.mean())/np.sqrt(x.var()+1e-7)
        l=s.net.run(None,{s.inp:z[None]})[0][0].astype(np.float64); l-=l.max(1,keepdims=True); l-=np.log(np.exp(l).sum(1,keepdims=True)); return l
    def align(s,a16,ipa):
        """phones [(char, start, end)] in seconds for every character of ipa, and a doubt: how much worse the line fits than whatever was heard, for each word and in all."""
        lp=s.hear(a16); T=len(lp); per=len(a16)/16000+.2; per/=T; U=s.units(ipa); P=[u for u in U if u[0]]; y=[s.blank]
        for u in P: y+=[s.vocab[u[0]],s.blank]
        y=np.array(y); K=len(y); d=np.full(K,-1e18); d[0]=lp[0,s.blank]; d[1]=lp[0,y[1]]; bp=np.zeros((T,K),np.int8); no2=np.array([k<2 or y[k]==s.blank or y[k]==y[k-2] for k in range(K)])
        for t in range(1,T):
            c=np.stack([d,np.r_[-1e18,d[:-1]],np.r_[-1e18,-1e18,d[:-2]]]); c[2,no2]=-1e18; bp[t]=c.argmax(0); d=c.max(0)+lp[t,y]
        k=K-1 if d[K-1]>d[K-2] else K-2; path=np.zeros(T,int)
        for t in range(T-1,-1,-1): path[t]=k; k-=int(bp[t,k])
        best=lp.max(1); mid=[]; sure=[]
        for j in range(len(P)):
            f=np.flatnonzero(path==2*j+1); mid.append(((f.mean()+.5) if len(f) else np.nan)*per-.1); g=np.arange(max(0,(f[0] if len(f) else 0)-2),min(T,(f[-1] if len(f) else 0)+3)); sure.append(float(lp[f,y[2*j+1]].max()) if len(f) else -20.)
        mid=np.array(mid); lev=np.sqrt(np.convolve(np.asarray(a16)**2,np.ones(240)/240,'same')[::80]+1e-12); quiet=lev<max(np.percentile(lev,95)*.035,1e-4)
        L=np.array([LONG.get(u[0],1.) for u in P]); edge=np.zeros((len(P),2)); gap={}   # each one's start and end
        def at(x): return int(np.clip(round(x*200),0,len(lev)-1))
        q=[k for k,u in enumerate(U) if u[0]]
        for j in range(len(P)):
            if j==0: edge[0,0]=max(0,mid[0]-.05*L[0])
            if j==len(P)-1: edge[j,1]=min(len(a16)/16000,mid[j]+.09*L[j]); break
            a,b=mid[j],mid[j+1]; m=a+(b-a)*L[j]/(L[j]+L[j+1]); stop=any(U[k][0] is None and ipa[U[k][1]]!=' ' for k in range(q[j]+1,q[j+1])); i0,i1=at(a),at(b); z=quiet[i0:i1+1]
            # the longest silence between the two
            best_=(0,0); r=0
            for n_,v in enumerate(z):
                r=r+1 if v else 0
                if r>best_[0]: best_=(r,n_)
            if best_[0]*.005>=(.05 if stop else .09): edge[j,1]=(i0+best_[1]-best_[0]+1)*.005; edge[j+1,0]=(i0+best_[1]+1)*.005
            elif b-a>.30: edge[j,1]=min(m,a+.13*L[j]); edge[j+1,0]=max(edge[j,1],b-.12*L[j+1])
            else: edge[j,1]=edge[j+1,0]=m
        # the first and the last sound reach as far as there is something to hear
        on=np.flatnonzero(~quiet)
        if len(on): edge[0,0]=max(edge[0,0]-.12,min(edge[0,0],on[0]*.005)); edge[-1,1]=min(max(edge[-1,1],on[-1]*.005),mid[-1]+.35)
        out=[]; j=0; last=0.; own={}
        for k,(t,c0,c1) in enumerate(U):
            if t: own[c0]=(j,c1); j+=1
        # hand the times out, character by character
        n=len(ipa); i=0; cur=float(edge[0,0]) if len(P) else 0.; seen=-1
        while i<n:
            if i in own:
                j,c1=own[i]; a,b=edge[j]; cs=[k for k in range(i,c1+1) if ipa[k] not in MARK]; w=(b-a)/max(1,len(cs)); m_=0
                for k in range(i,c1+1):
                    if ipa[k] in MARK: out.append((ipa[k],a+w*m_,a+w*m_))
                    else: out.append((ipa[k],a+w*m_,a+w*(m_+1))); m_+=1
                cur=float(b); seen=j; i=c1+1
            else:
                nx=float(edge[seen+1,0]) if seen+1<len(P) else cur
                if ipa[i] in STOP and (i+1>=n or ipa[i+1] not in STOP) : out.append((ipa[i],cur,max(cur,nx))); cur=max(cur,nx)
                else: out.append((ipa[i],cur,cur))
                i+=1
        wd=[]; r=iter(sure); w=[]
        for t,_,_ in U+[(None,0,0)]:
            if t: w.append(next(r))
            elif w: wd.append(float(np.mean(w))); w=[]
        return out,dict(doubt=-float(np.mean(sure)) if sure else 9.,words=wd,left=float(-(d.max()-best.sum())/max(1,T)))
