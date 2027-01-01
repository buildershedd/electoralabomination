import numpy as np,subprocess
SR=44100; rd=lambda f:np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,'f4').reshape(-1,2)
x=rd('tech-rave__TechRave.wav'); O=.03; B=1.5; out=np.zeros((int(90*SR),2)); X=int(.012*SR)
def put(film,orig,bars):
    a=int((O+orig*B)*SR); n=int(bars*B*SR); i=int(film*B*SR); s=x[max(0,a-X):a+n+X].copy(); pre=min(X,a); w=np.ones(len(s)); w[:2*X]=np.sin(np.linspace(0,np.pi/2,2*X)); w[-2*X:]=np.cos(np.linspace(0,np.pi/2,2*X))
    if film==0: s=s[X:]; w=w[X:]; w[:200]=np.linspace(0,1,200); i+=X
    j=i-X; m=min(len(s),len(out)-j); out[j:j+m]+=s[:m]*w[:m,None]
put(0,12,7); put(7,20,8); put(15,28,32); put(47,74,5); put(52,28,4)
# silence, then the track's own ending
put(56.5,82.5,3.5)
g=np.ones(len(out)); e=int(84*SR); f=int(.05*SR); g[e-f:e]=np.linspace(1,0,f); g[e:int(84.74*SR)]=0; out*=g[:,None]
out.astype('f4').tofile('t.f32'); subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','t.f32','-af','volume=-1dB','-ar','48000','techrave.wav'])
print([round(20*np.log10(np.sqrt(np.mean(s**2))+1e-5)) for s in np.array_split(out,60)], np.abs(out).max())
