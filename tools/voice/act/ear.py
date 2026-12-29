"""Listens for the others, in a process of its own because its libraries want another Python.
One JSON line in: [path, ...] of wavs. One out: [[what was heard, who it sounded like], ...]"""
import sys,json,numpy as np,soundfile as sf,sherpa_onnx as S
from where import EAR
W=EAR+'sherpa-onnx-whisper-base.en/base.en-'
rec=S.OfflineRecognizer.from_whisper(encoder=W+'encoder.int8.onnx',decoder=W+'decoder.int8.onnx',tokens=W+'tokens.txt',num_threads=1)
who=S.SpeakerEmbeddingExtractor(S.SpeakerEmbeddingExtractorConfig(model=EAR+'spk.onnx',num_threads=1))
def hear(a,sr):
    s=rec.create_stream(); s.accept_waveform(sr,np.concatenate([np.zeros(int(sr*.3),np.float32),a,np.zeros(int(sr*.5),np.float32)])); rec.decode_stream(s); return s.result.text.strip()
def voice(a,sr):
    s=who.create_stream(); s.accept_waveform(sr,a); s.input_finished(); e=np.array(who.compute(s)); return [round(float(x),4) for x in e/np.linalg.norm(e)]
real=sys.stdout; sys.stdout=sys.stderr; print('ready',file=real,flush=True)
for line in sys.stdin:
    out=[]
    for p in json.loads(line):
        a,sr=sf.read(p,dtype='float32'); a=a if a.ndim==1 else a.mean(1); a=a/(np.abs(a).max()+1e-9)*.7; out.append([hear(a,sr),voice(a,sr)])
    print(json.dumps(out),file=real,flush=True)
