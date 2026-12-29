"""same.py <face.wav> <out dir> <wav...>: the same performances in one person's voice. The model that invents voices gives
somebody else every time; this keeps how a clip is played and takes who is speaking from `face`."""
import sys,os; import turbo,numpy as np,soundfile as sf; from speak import tidy
class V(turbo.Turbo):
    def __init__(s,threads=2):
        import onnxruntime as ort; o=ort.SessionOptions(); o.intra_op_num_threads=threads; o.add_session_config_entry('session.intra_op.allow_spinning','0'); o.enable_cpu_mem_arena=False
        s.f=lambda n:ort.InferenceSession(turbo.M+'onnx/'+n+'.onnx',o,providers=['CPUExecutionProvider']); s.enc=None; s.voices={}
if __name__=='__main__':
    face,out,*P=sys.argv[1:]; os.makedirs(out,exist_ok=True); v=V(); [v.voice(p) for p in [face,*P]]; v.enc=None; v.dec=v.f('conditional_decoder')
    for p in P:
        t=v.voice(p)[1][0]; w=v.sound(t[t<6561],face,int(os.environ.get('KEEP_','125'))); sf.write(out+'/'+os.path.basename(p),tidy(w,1.2),24000); print(p,len(t)/25,flush=True)
