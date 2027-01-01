import json,wave,numpy as np,glob,os,subprocess,sys
R=sys.argv[1].rstrip('/')+'/'; SR=48000 # the SFX Kit's folder
raw=json.load(open(R+'sounds.json'))['sounds']; raw=raw.values() if isinstance(raw,dict) else raw; rec={(r.get('id') or r.get('name')):r for r in raw}; path={os.path.basename(f)[:-4]:f for f in glob.glob(R+'sounds/*/*.wav')}
def read(n):
    w=wave.open(path[n]); d=np.frombuffer(w.readframes(w.getnframes()),'u1').reshape(-1,3); x=(d[:,0].astype('i4')|(d[:,1].astype('i4')<<8)|(d[:,2].astype('i4')<<16)); x=np.where(x>=1<<23,x-(1<<24),x)/2**23; x=x.reshape(-1,w.getnchannels()); return np.repeat(x,2,1) if x.shape[1]==1 else x
def music(f): return np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,'f4').reshape(-1,2).copy()
ids='hook real twist turnout lines pr rank size uk six deal primary world weekly daily night peak end'.split()
def make(film,mf,T,news=False):
    t=dict(zip(ids,T)); d={a:(T[i+1] if i+1<len(T) else 90)-T[i] for i,a in enumerate(ids)}; N=int(90*SR); fx=np.zeros((N+6*SR,2)); cnt=0
    def hit(n,at,db=0,pan=0):
        nonlocal cnt
        x=read(n); i=int(round((at-rec[n]['sync']['at'])*SR)); 
        if i<0: x=x[-i:]; i=0
        fx[i:i+len(x)]+=x*10**(db/20)*np.array([1-max(0,pan)*.5,1+min(0,pan)*.5]); cnt+=1
    # every change of scene
    for a in ids[1:16]:
        hit('whoosh-medium-hard' if news or film in 'AC' else {'size':'digital-glitch-clear','rank':'foley-paper-touch','twist':'cinematic-slam-big'}.get(a,'whoosh-medium-hard'),t[a],-3); hit('impact-deep-firm' if a in('real','six','deal','night','weekly') else 'impact-heavy-firm',t[a]+(.2 if news else .1),-5)
        if film=='C': hit('foley-paper-touch',t[a]-.05,-3)
        if news: hit('swish-hard',t[a]+.3,-8)
    for i in range(3): hit('impact-heavy-hard',[.05,.25,.42][i]+.05,-5)
    hit('data-countup-long' if 'data-countup-long' in rec else 'data-countup-medium',t['real']+.8,-9); hit('data-number-land',t['real']+3.4,-4); hit('boom-hit-medium',t['real']+3.4,-8)
    hit('reverse-whoosh-medium-strong',t['twist'],-3); hit('appear-burst' if 'appear-burst' in rec else 'cinematic-slam-big',t['twist']+.15,-7)
    hit('transform-stretch' if 'transform-stretch' in rec else 'riser-2s-soft',t['turnout']+(1.3 if 'transform-stretch' in rec else 3.2),-7); hit('click-toggle-on-medium',t['turnout']+1.3,-3); hit('data-number-land',t['turnout']+3.2,-3); hit('impact-deep-hard',t['turnout']+3.1,-7)
    for i in range(7): hit('impact-light-firm',t['lines']+1.2+i*.2,-9,(i-3)*.3)
    hit('mechanical-lock-light',t['lines']+2.65,-2)
    for i in range(9): hit('pop-small-in',t['pr']+1.9+i*.07,-9,(i-4)*.1)
    hit('whoosh-slow-soft',t['pr']+.6,-6)
    for i in range(3): hit('foley-paper-touch',t['rank']+.6+i*.12,-2,(i-1)*.6)
    hit('writing-pen-tick',t['rank']+1.2,-3); hit('whoosh-fast-medium',t['rank']+2.1,-5); hit('data-number-land',t['rank']+2.9,-6)
    hit('transform-grow',t['size']+.8,-5); X=t['size']+d['size']*.52; hit('riser-1s-strong',X+.02,-8); hit('boom-drop-medium',X+.05,-5); hit('data-countup-medium',X+.1,-8)
    hit('whoosh-slow-medium',t['uk']+1.3,-4); hit('props-bell' if 'props-bell' in rec else 'tone-ding-mid',t['uk']+1.0,-9)
    for i in range(6): hit('pop-medium-in',t['six']+.85+i*.12,-9,(i-2.5)*.25)
    hit('impact-heavy-hard',t['six']+2.33,-1); hit('notification-failure-knock',t['six']+2.4,-10)
    for u in (.3,.9,2.5,3.15): hit('impact-medium-firm',t['deal']+u+.12,-2)
    hit('digital-denied',t['deal']+1.55,-7); hit('whoosh-fast-hard',t['deal']+2.3,-6); hit('notification-success-chime',t['deal']+3.8,-6); hit('impact-heavy-hard',t['deal']+3.77,-3)
    hit('data-countup-medium',t['primary']+.9,-9); hit('data-number-land',t['primary']+2.8,-5)
    for i in range(7): hit('whoosh-fast-medium',t['world']+.45+i*(d['world']-.45)/7,-4,(-1)**i*.4)
    c=d['weekly']/3.6; w1=t['weekly']+.5; w2=w1+c*.95; w3=w2+c*1.05
    for w in (w1,w2,w3): hit('impact-deep-hard',w+.03,-3)
    for i in range(4): hit('pop-medium-in',w1+.05+i*.07,-8,(i-1.5)*.35); hit('click-tap-medium',w2+.28+i*.175,-5)
    hit('click-button-medium',w2+1.28,0); hit('celebration-popper',w3+.1,-7)
    for i in range(5): hit('tone-step-%d'%(i+1),t['daily']+.78+i*.09,-8)
    n=json.load(open('out/meta.json'))['night']['T']; k0=14; k1=next(i for i,q in enumerate(n) if q['won'])+1; sg=lambda q:np.sign(q['seats'][0]-q['seats'][1]); sp=lambda k:t['night']+.5+((k-k0)/(k1-k0))*(d['night']-1.9)
    for k in range(k0,k1+1):
        if sg(n[k]) and sg(n[k-1]) and sg(n[k])!=sg(n[k-1]): hit('impact-heavy-hard',sp(k)+.05,-3); hit('swish-hard',sp(k),-6)
        elif n[k]['seats']!=n[k-1]['seats']: hit('notification-message-in-soft' if k%3==0 else 'pop-small-in',sp(k),-9)
    hit('cinematic-drum-big',sp(k1)+.04,-4); hit('celebration-applause-small',sp(k1)+.1,-9)
    p=t['peak']
    if news:
        for i in range(8): hit('whoosh-fast-hard',p+i*.8626+.1,-5,(-1)**i*.4)
    else:
        for c in (0,.75,1.5,2.25,3,3.375,3.75,4.125,4.5,4.875,5.25,5.625): hit('whoosh-fast-hard',p+c,-6); hit('impact-medium-hard',p+c+.03,-6)
    hit('boom-drop-strong',p+.02,-5); e=t['end']; hit('riser-2s-strong',e-.76,-6); hit('reverse-whoosh-short-strong',e-.02,-5)
    hit('cinematic-drum-massive',e+.03,1); hit('bass-sub-drop-medium',e+.03,-5)
    for i in range(4): hit('impact-heavy-hard',e+.85+i*.07,-8)
    hit('whoosh-fast-hard',e+1.45,-3); hit('impact-medium-hard',e+1.6,-3); hit('shimmer-medium-bright' if film=='A' else 'pop-medium-in',e+2.0,-9)
    fx=fx[:N]; m=music(mf)[:N]; m=np.pad(m,((0,N-len(m)),(0,0)))
    g=np.ones(N); a=int((e-.75)*SR); b=int((e-.02)*SR); f=int(.05*SR)
    if news: g[a-f:a]=np.linspace(1,0,f); g[a:b]=0; g[b:b+f]=np.linspace(0,1,f)
    m/=np.sqrt(np.mean(m**2)); fx/=np.sqrt(np.mean(fx**2)); env=np.abs(fx).max(1); k=int(.03*SR); env=np.convolve(env,np.ones(k)/k,'same'); duck=1-.38*np.clip(env/3.5,0,1)
    o=m*(g*duck)[:,None]*.2+fx*.145; fd=int(.9*SR); o[-fd:]*=np.linspace(1,0,fd)[:,None]; o=np.tanh(o*1.15)/1.15
    with wave.open(f'raw{film}.wav','wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(o,-1,1)*32767).astype('<i2').tobytes())
    q=subprocess.run(['ffmpeg','-hide_banner','-i',f'raw{film}.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr; I=json.loads(q[q.rindex('{'):])
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',f'raw{film}.wav','-af',f"volume={-14-float(I['input_i'])}dB,alimiter=limit=0.8:level=false",'-ar','48000',f'sound{film}.wav'])
    r=subprocess.run(['ffmpeg','-hide_banner','-i',f'sound{film}.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; import re; print(film,cnt,'effects',re.findall(r'I:\s+\S+ LUFS',r)[-1],re.findall(r'Peak:\s+\S+ dBFS',r)[-1])
A=[0,3,9,12,18,22.5,27,31.5,37.5,42,46.5,52.5,57,61.5,67.5,70.5,78,84.75]; D=[0,2.648,8.686,12.136,18.175,22.488,26.801,31.114,37.152,42.327,46.64,52.679,56.992,61.305,67.343,70.793,77.694,84.595]
for f in 'A': make(f,'../music/techrave.wav',A)
