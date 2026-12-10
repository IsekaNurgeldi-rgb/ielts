import sys,torch,torchaudio as ta
from chatterbox.tts import ChatterboxTTS
from lab_text import LINES,GAPS
refM,refF,ex,cfg,out=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),sys.argv[5]
m=ChatterboxTTS.from_pretrained(device="cpu");torch.manual_seed(7)
seg=[]
for i,(w,t) in enumerate(LINES):
  seg.append(m.generate(t,audio_prompt_path=refM if w=="A" else refF,exaggeration=ex,cfg_weight=cfg))
  if i<len(GAPS): seg.append(torch.zeros(1,int(m.sr*GAPS[i])))
ta.save(out,torch.cat(seg,dim=1),m.sr,encoding="PCM_S",bits_per_sample=16);print("ok",out)
