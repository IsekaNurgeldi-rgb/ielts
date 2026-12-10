import json,subprocess,re,sys,os,soundfile as sf,numpy as np
res={}
for n in ['c0','v1','v2','v3','v4','v5']:
  a,sr=sf.read(f'{n}.wav');a=a if a.ndim==1 else a.mean(1)
  def lufs(f):
    o=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1])
  spec=np.abs(np.fft.rfft(a))**2;fr=np.fft.rfftfreq(len(a),1/sr)
  hf=10*np.log10(spec[fr>4000].sum()/spec.sum())
  bw=fr[np.where(np.cumsum(spec)/spec.sum()>0.995)[0][0]]
  L=lufs(f'{n}.wav');g=-26-L
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f'{n}.wav','-af',f'volume={g:.2f}dB','-c:a','pcm_s16le',f'{n}_eq.wav'],check=True)
  res[n]=dict(sr=sr,dur=round(len(a)/sr,1),peak_db=round(20*np.log10(np.abs(a).max()),1),clip=int((np.abs(a)>0.999).sum()),lufs=L,gain=round(g,1),hf_db=round(hf,1),bw99_5=int(bw),size=os.path.getsize(f'{n}.wav'))
json.dump(res,open('analysis.json','w'),indent=1);print(json.dumps(res,indent=1))
