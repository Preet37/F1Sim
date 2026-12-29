# Turbo's language model out of its ONNX file, so torch can run it on the AMX unit in batches.
import onnx,numpy as np
from onnx import numpy_helper as nh
from where import TURBO,WORK; M=TURBO+'onnx/'
out={}
for f in ('language_model','embed_tokens'):
    m=onnx.load(M+f+'.onnx')
    for i in m.graph.initializer:
        if len(i.dims)>0:
            a=nh.to_array(i); print(f,i.name,a.shape,a.dtype,abs(a).max()) if 'layers.' not in i.name else 0
            out[i.name if f=='language_model' else 'emb.'+i.name]=a.astype(np.float16) if a.dtype==np.float32 else a
    print([ (n.op_type,list(n.input)[:4],list(n.output)) for n in m.graph.node][:12] if f!='language_model' else '')
np.savez(WORK+'m/lm.npz',**out)
