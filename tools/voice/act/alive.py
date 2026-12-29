"""How alive a line is, in numbers, and whether anything is broken in the sound. numpy only."""
import numpy as np
from scipy import signal
SR=16000; HOP=160; W=640
def to16(a,sr):
    a=np.asarray(a,np.float32); a=a if a.ndim==1 else a.mean(1)
    if sr!=SR: g=np.gcd(int(sr),SR); a=signal.resample_poly(a,SR//g,sr//g)
    return a.astype(np.float32)
def pitch(a,lo=55,hi=520):
    """Hz for each hundredth of a second, nan where nobody is voicing: normalised autocorrelation, best path."""
    a=signal.sosfilt(signal.butter(2,[60,1100],'bandpass',fs=SR,output='sos'),a); n=max(1,(len(a)-2*W)//HOP+1); a=np.pad(a,(0,max(0,2*W+HOP-len(a))))
    F=np.lib.stride_tricks.sliding_window_view(a,2*W)[::HOP][:n]; w=np.hanning(2*W); X=np.fft.rfft(F*w,4096); r=np.fft.irfft(np.abs(X)**2)[:,:SR//lo+2]; rw=np.fft.irfft(np.abs(np.fft.rfft(w,4096))**2)[:SR//lo+2]
    r=r/(r[:,:1]+1e-9)/(rw/rw[0]); L=np.arange(r.shape[1]); r[:,:SR//hi]=0
    pk=(r[:,1:-1]>r[:,:-2])&(r[:,1:-1]>=r[:,2:]); s=np.where(pk,r[:,1:-1],0)-0.015*np.log2(np.maximum(L[1:-1],1)/ (SR/hi)); C=6; idx=np.argsort(-s,1)[:,:C]; sc=np.take_along_axis(s,idx,1); lag=idx+1.0
    y0,y1,y2=(np.take_along_axis(r,idx+k,1) for k in (0,1,2)); d=y0-2*y1+y2; lag=lag+np.where(np.abs(d)>1e-9,0.5*(y0-y2)/np.where(np.abs(d)>1e-9,d,1),0).clip(-.5,.5)
    st=12*np.log2(SR/np.maximum(lag,1)); D=sc[0].copy(); bp=np.zeros((n,C),int)
    for t in range(1,n):
        c=D[None]-0.03*np.minimum(np.abs(st[t][:,None]-st[t-1][None]),14)*np.minimum(1,2*max(sc[t].max(),0)); bp[t]=c.argmax(1); D=c.max(1)+sc[t]
    k=int(D.argmax()); path=np.zeros(n,int)
    for t in range(n-1,-1,-1): path[t]=k; k=bp[t,k]
    i=np.arange(n); f=SR/np.maximum(lag[i,path],1); v=sc[i,path]; e=np.sqrt((F**2).mean(1)); f[(v<.52)|(e<np.percentile(e,95)*.05)]=np.nan
    return f
def live(a,sr,words=None):
    a=to16(a,sr); f=pitch(a); n=len(f); rms=np.sqrt(np.convolve(a**2,np.ones(480)/480,'same')[W::HOP][:n]+1e-10); n=min(n,len(rms)); f,rms=f[:n],rms[:n]; db=20*np.log10(rms); top=np.percentile(db,95); on=db>top-30
    st=12*np.log2(f); st[~on]=np.nan; mid=np.nanmedian(st) if np.isfinite(st).any() else 80; st=st-mid; st[np.abs(st)>17]=np.nan
    # short islands of voicing are not a melody
    ok=np.isfinite(st); e=np.flatnonzero(np.diff(np.r_[0,ok.astype(int),0])); 
    for x,y in zip(e[::2],e[1::2]):
        if y-x<6: st[x:y]=np.nan
        else: st[x:y]=signal.medfilt(st[x:y],5); st[x]=st[x+1]; st[y-1]=st[y-2]
    j=np.abs(np.diff(st,prepend=np.nan))>2.5; st[j|np.roll(j,-1)]=np.nan
    q=st[np.isfinite(st)]; ix=np.flatnonzero(on); i0,i1=(ix[0],ix[-1]+1) if len(ix) else (0,n); g=np.flatnonzero(np.diff(np.r_[0,(~on[i0:i1]).astype(int),0])); P=[(y-x)/100 for x,y in zip(g[::2],g[1::2]) if y-x>=12]
    dur=(i1-i0)/100; talk=max(.2,dur-sum(P)); d=np.abs(st[6:]-st[:-6])/.06; d=d[np.isfinite(d)]
    env=signal.sosfiltfilt(signal.butter(2,9,fs=100,output='sos'),rms) if n>30 else rms; pk,_=signal.find_peaks(env[i0:i1],prominence=rms.max()*.05,distance=8); lv=20*np.log10(np.maximum(env[i0:i1][pk],1e-6)) if len(pk) else np.zeros(1); gap=np.diff(pk)/100; gap=gap[gap<.45]
    r=dict(hz=float(2**(mid/12)),range=float(np.percentile(q,92)-np.percentile(q,8)) if len(q)>15 else 0.,sway=float(q.std()) if len(q)>15 else 0.,moves=float(d.mean()) if len(d)>10 else 0.,stress=float(lv.std()),loud=float(np.percentile(db[on],90)-np.percentile(db[on],10)) if on.any() else 0.,tempo=float(gap.std()/gap.mean()) if len(gap)>3 else 0.,seconds=dur,pause=float(sum(P)),longest=float(max(P,default=0)),level=float(top))
    if words: r['wps']=words/talk
    return r
def score(r):
    """About 1 for an ordinary actor's line. Pitch counts for most, because its absence is what a robot sounds like."""
    return .34*min(r['range'],16)/9+.2*min(r['moves'],40)/22+.16*min(r['stress'],8)/4.5+.14*min(r['tempo'],.6)/.38+.16*min(r['pause']/max(r['seconds'],.5),.3)/.14
def broken(a,sr,tail=.05):
    """Things an ear would call a fault: a click, a cut end, clipping, a long hole."""
    a=np.asarray(a,np.float32); m=np.abs(a).max()+1e-9; out=[]; d=np.abs(np.diff(a,2)); loc=np.sqrt(signal.fftconvolve(d**2,np.ones(int(sr*.02))/int(sr*.02),'same').clip(0)+1e-12); 
    if (d>np.maximum(14*loc,.25*m)).any(): out.append('click')
    k=int(sr*.012); e=np.sqrt(np.convolve(a**2,np.ones(k)/k,'valid')[::k]); 
    if e[-3:].max()>.16*e.max(): out.append('cut end')
    if e[:2].max()>.3*e.max(): out.append('cut start')
    if (np.abs(a)>.995*m).mean()>.002: out.append('clipped')
    return out
if __name__=='__main__':
    import sys,soundfile as sf
    for p in sys.argv[1:]:
        a,sr=sf.read(p); r=live(a,sr); print(p.split('/')[-1][:-4].ljust(16),'%.2f'%score(r),' '.join('%s %.2f'%(k,v) for k,v in r.items()),broken(a,sr))
