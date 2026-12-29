"""design2.py <jobs.json> <out dir> [batch]: Qwen3-TTS VoiceDesign, with every matrix laid out once for the AMX unit instead of again for every word."""
import sys,json,time,os,torch,resource,soundfile as sf,transformers
torch.set_num_threads(int(os.environ.get('N','2'))); transformers.logging.set_verbosity_error()
from qwen_tts import Qwen3TTSModel; from where import DESIGN
jobs,out=sys.argv[1:3]; B=int(sys.argv[3]) if len(sys.argv)>3 else 6
t0=time.time(); m=Qwen3TTSModel.from_pretrained(DESIGN,dtype=torch.bfloat16,device_map='cpu',attn_implementation='sdpa')
tk=m.model.speech_tokenizer; tk.model.float()
class Packed(torch.nn.Module):
    def __init__(s,l):
        super().__init__(); s.w=torch.ops.mkldnn._reorder_linear_weight(l.weight.data.contiguous(),B); s.b=None if l.bias is None else l.bias.data
    def forward(s,x): b=x.shape; return torch.ops.mkldnn._linear_pointwise(x.reshape(-1,b[-1]),s.w,s.b,'none',[],'').view(*b[:-1],-1)
n=0
with torch.inference_mode():
    for mod in list(m.model.talker.modules()):
        for k,c in list(mod.named_children()):
            if type(c) is torch.nn.Linear and c.weight.dtype==torch.bfloat16 and k!='codec_head': setattr(mod,k,Packed(c)); n+=1; del c
_d=tk.decode
def one(l): r=[_d([x]) for x in l]; return [w[0] for w,_ in r],r[0][1]
tk.decode=one
for k in tk.model.modules():
    if type(k).__dict__.get('chunked_decode'): k.chunked_decode=(lambda c,o=k.chunked_decode,**kw:o(c,chunk_size=50,left_context_size=25))
print('loaded in %.0f s, %d matrices'%(time.time()-t0,n),flush=True)
os.makedirs(out,exist_ok=True); J=[j for j in json.load(open(jobs)) if not os.path.exists(f"{out}/{j['id']}.wav")]
for i in range(0,len(J),B):
    b=J[i:i+B]; torch.manual_seed(b[0]['seed']); t=time.time(); c=time.process_time()
    with torch.inference_mode(): w,sr=m.generate_voice_design(text=[j['text'] for j in b],instruct=[j['instruct'] for j in b],language=['English']*len(b),max_new_tokens=230)
    s=sum(len(a)/sr for a in w)
    for j,a in zip(b,w): sf.write(f"{out}/{j['id']}.wav",a,sr)
    print(b[0]['id'],b[-1]['id'],'%.1f s of speech in %.1f s, cpu %.1f, %.1f GB'%(s,time.time()-t,time.process_time()-c,resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6),flush=True)
print('DESIGN DONE',flush=True)
