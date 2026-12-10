import sys,numpy as np,soundfile as sf
from kokoro import KPipeline
from lab_text import LINES,GAPS
p=KPipeline(lang_code='b');M,F,spd,out=sys.argv[1],sys.argv[2],float(sys.argv[3]),sys.argv[4]
seg=[]
for i,(w,t) in enumerate(LINES):
  seg.append(np.concatenate([x.audio.numpy() for x in p(t,voice=M if w=="A" else F,speed=spd)]))
  if i<len(GAPS): seg.append(np.zeros(int(24000*GAPS[i])))
sf.write(out,np.concatenate(seg),24000,subtype='PCM_16')
