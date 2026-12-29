"""Chatterbox Turbo: the language model in torch (bf16, many takes at once), the rest in onnxruntime."""
import hashlib,numpy as np,torch,onnxruntime as ort,time,os
import torch.nn.functional as F
from tokenizers import Tokenizer
from where import TURBO as M,WORK
SR=24000; START,STOP,SIL=6561,6562,4299; L,H,D=24,16,1024
def pack(w,b): return torch.ops.mkldnn._reorder_linear_weight(w,16),b
def lin(x,wb):
    b=x.shape; return torch.ops.mkldnn._linear_pointwise(x.reshape(-1,b[-1]),wb[0],wb[1],'none',[],'').view(*b[:-1],-1)
class LM:
    def __init__(s):
        z=np.load(WORK+'m/lm.npz'); g=lambda k:torch.from_numpy(z[k].astype(np.float32))
        B=torch.bfloat16; s.wpe=g('transformer.wpe.weight').to(B); s.lay=[]
        for i in range(L):
            p=f'model.layers.{i}.'; q=lambda n:(g(p+n+'.MatMul.weight').T.contiguous().to(B),g(p+n+'.Add.bias').to(B)); n=lambda k:(g(p+k+'_layernorm.weight').to(B),g(p+k+'_layernorm.bias').to(B))
            a=[q('attn.'+k+'_proj') for k in 'qkv']; s.lay.append((n('ln_1'),pack(torch.cat([w for w,_ in a]),torch.cat([b for _,b in a])),pack(*q('attn.o_proj')),n('ln_2'),pack(*q('mlp.fc1')),pack(*q('mlp.fc2'))))
        p='model.layers.24.final_norm_layernorm.'; s.fin=(g(p+'weight').to(B),g(p+'bias').to(B)); s.head=pack(g('lm_head.MatMul.weight').T.contiguous().to(B),g('lm_head.Add.bias').to(B)); s.te,s.se=(torch.from_numpy(z['emb.'+k+'_emb.weight'].astype(np.float32)) for k in ('text','speech'))
    def run(s,x,pos,mask,kv,at):
        """x (b,t,D); kv preallocated; writes at [at,at+t)."""
        b,t,_=x.shape; x=x+s.wpe[pos]
        for i,(n1,qkv,o,n2,f1,f2) in enumerate(s.lay):
            y=lin(F.layer_norm(x,(D,),*n1),qkv).view(b,t,3,H,D//H).permute(2,0,3,1,4)
            K,W=kv[i]; K[:,:,at:at+t]=y[1]; W[:,:,at:at+t]=y[2]
            y=F.scaled_dot_product_attention(y[0],K[:,:,:at+t],W[:,:,:at+t],attn_mask=mask)
            x=x+lin(y.transpose(1,2).reshape(b,t,D),o)
            x=x+lin(F.gelu(lin(F.layer_norm(x,(D,),*n2),f1),approximate='tanh'),f2)
        return lin(F.layer_norm(x[:,-1:],(D,),*s.fin),s.head)[:,0].float()
class Turbo:
    def __init__(s,threads=2):
        torch.set_num_threads(threads); o=ort.SessionOptions(); o.intra_op_num_threads=threads; o.add_session_config_entry('session.intra_op.allow_spinning','0'); o.enable_cpu_mem_arena=False; o.enable_mem_pattern=False
        s.f=lambda n:ort.InferenceSession(M+'onnx/'+n+'.onnx',o,providers=['CPUExecutionProvider'])
        s.enc=None; s.dec=s.f('conditional_decoder'); s.lm=LM(); s.tok=Tokenizer.from_file(M+'tokenizer.json'); s.voices={}
    def voice(s,ref):
        """What the encoder hears in a reference clip. Kept on disk, so the encoder need not be loaded again."""
        if ref not in s.voices:
            os.makedirs(WORK+'enc',exist_ok=True); c=WORK+'enc/'+hashlib.sha1(open(ref,'rb').read()).hexdigest()[:16]+'.npz'
            if not os.path.exists(c):
                import soundfile as sf
                from scipy import signal
                a,sr=sf.read(ref,dtype='float32'); a=a if a.ndim==1 else a.mean(1)
                if sr!=SR: a=signal.resample_poly(a,SR,sr).astype(np.float32)
                s.enc=s.enc or s.f('speech_encoder'); r=s.enc.run(None,{'audio_values':a[None]}); np.savez(c,*r)
            z=np.load(c); s.voices[ref]=[z[f'arr_{i}'] for i in range(4)]
        return s.voices[ref]
    def words(s,text):
        i=torch.tensor([t for t in s.tok.encode(text).ids if t!=50256]); return torch.cat([s.lm.te[i],s.lm.se[[START,START]]])
    @torch.inference_mode()
    def tokens(s,jobs,topk=1000,longest=None):
        """jobs: [(text, ref, seed, temp, top_p, penalty)] -> [tokens or None when it never stopped]"""
        X=[torch.cat([torch.from_numpy(s.voice(r)[0][0]),s.words(t)]) for t,r,*_ in jobs]; b=len(X); n=max(len(x) for x in X)
        cap=[longest or int(50+len(t)*2.9) for t,*_ in jobs]; mx=max(cap); B=torch.bfloat16
        x=torch.zeros(b,n,D); ok=torch.zeros(b,n+mx+2,dtype=torch.bool); pos=torch.zeros(b,n,dtype=torch.long); lens=torch.tensor([len(v) for v in X])
        for i,v in enumerate(X): x[i,n-len(v):]=v; ok[i,n-len(v):]=True; pos[i,n-len(v):]=torch.arange(len(v))
        kv=[(torch.zeros(b,H,n+mx+2,D//H,dtype=B),torch.zeros(b,H,n+mx+2,D//H,dtype=B)) for _ in range(L)]
        m=torch.tril(torch.ones(n,n,dtype=torch.bool))[None]&ok[:,None,:n]; m=m|torch.eye(n,dtype=torch.bool)[None]
        l=s.lm.run(x.to(B),pos,m[:,None],kv,0); R=[np.random.default_rng(j[2]) for j in jobs]; got=[[START] for _ in jobs]; done=[None]*b; at=n
        temp=torch.tensor([j[3] for j in jobs])[:,None]; tp=[j[4] for j in jobs]; pen=torch.tensor([j[5] for j in jobs])[:,None]; seen=torch.zeros(b,6563,dtype=torch.bool); seen[:,START]=True
        live=list(range(b))
        for step in range(mx):
            q=torch.where(seen[live],torch.where(l<0,l*pen[live],l/pen[live]),l)/temp[live]; v,k=q.topk(topk,1); p=v.softmax(1).double().numpy(); nx=[]
            for r,i in enumerate(live):
                c=p[r].cumsum(); w=max(1,int(np.searchsorted(c,tp[i]))+1); t=int(k[r,min(w-1,int(np.searchsorted(c[:w],R[i].random()*c[min(w,len(c))-1])))]); got[i].append(t); nx.append(t); seen[i,t]=True
                if t==STOP: done[i]=[z for z in got[i][1:-1] if z<START]
            keep=[r for r,i in enumerate(live) if done[i] is None and step+1<cap[i]]
            if not keep: break
            if len(keep)<len(live):
                kv=[(a[keep],c[keep]) for a,c in kv]; live=[live[r] for r in keep]; nx=[nx[r] for r in keep]
            e=s.lm.se[torch.tensor(nx)][:,None]; at+=1; l=s.lm.run(e.to(B),(lens[live]+step)[:,None],ok_mask(ok,live,at,n),kv,at-1)
        return done
    def sound(s,toks,ref,keep=0):
        cond,prompt,spk,feat=s.voice(ref)
        if keep and prompt.shape[1]>keep: prompt,feat=prompt[:,:keep],feat[:,:keep*2]
        sp=np.array([list(toks)+[SIL]*3],np.int64)
        return s.dec.run(None,dict(speech_tokens=np.concatenate([prompt,sp],1),speaker_embeddings=spk,speaker_features=feat))[0].squeeze().astype(np.float32)
def ok_mask(ok,live,at,n):
    m=ok[live,:at].clone(); m[:,n:]=True; return m[:,None,None]
