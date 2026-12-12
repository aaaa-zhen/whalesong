"""Render the three original, phase-locked stems of 沙海鲸歌.
Requires numpy, scipy and ffmpeg. No sample libraries or input recordings.
"""
from pathlib import Path
from math import sin
import numpy as np
from scipy import signal
from scipy.io import wavfile
import subprocess
import sys

SR=32000
BEAT=60/64
BAR=BEAT*4
LENGTH=BAR*32
SIZE=round(SR*LENGTH)
PI=np.pi
R=np.random.default_rng(9340)
A=np.zeros((SIZE,2),dtype=np.float32)
def hz(m):return 440*2**((m-69)/12)
def time(d):return np.arange(round(d*SR),dtype=float)/SR
def soft(t):return (3-2*t.clip(0,1))*t.clip(0,1)**2
def noise(t,cutoff,order=2,kind='lowpass'):
    v=signal.sosfilt(signal.butter(order,cutoff,btype=kind,fs=SR,output='sos'),R.standard_normal(len(t)))
    return v/(np.std(v)+1e-6)
def smooth(t,rate):
    points=np.arange(-1,t[-1]*rate+2)
    return np.interp(t*rate,points,R.standard_normal(len(points)))
def put(at,x,vol,pan=0):
    start=round(at*SR)%SIZE
    i=min(len(x),SIZE-start)
    gains=[np.cos((pan+1)*PI/4),np.sin((pan+1)*PI/4)]
    for ch,k in enumerate(gains):
        A[start:start+i,ch]+=x[:i]*(k*vol)
        if i<len(x):A[:len(x)-i,ch]+=x[i:]*(k*vol)
def voice(at,m,d,v,p,kind='choir',swell=.6,layer=0):
    # Slow fluctuations of bow pressure and pitch, with an independent
    # vibrato rate and phase for every player in the section.
    t=time(d+.55)
    f=hz(m)
    s=(t/d).clip(0,1)
    lf=smooth(t,2.1)
    mod=np.sin(2*PI*t*R.uniform(4.6,5.54)+smooth(t,.96)*.41)
    amp=soft(t/swell)*soft((d+.52-t)/(swell+.37))
    amp*=.81+.165*np.sin(s*PI)+.047*lf+.024*mod
    depth=.0019 if kind=='cello' else .00138
    detune=R.normal()*.00138 if layer else R.normal()*.00045
    offset=mod*depth*soft(t/.63)+.00069*lf-.0033*np.exp(-t*5)+detune
    phase=np.cumsum(2*PI*f*(1+offset)/SR)+R.uniform(0,2*PI)
    def peak(h,mu,sig):return np.exp(-.5*((f*h-mu)/sig)**2)
    y=np.zeros_like(t)
    if kind=='choir':
        for h in range(1,min(18,int(5100/f))):
            a=(.53+1.47*peak(h,510,170)+1.08*peak(h,880,150)+.26*peak(h,2190,220))/h**1.76
            y+=a*np.sin(h*phase+R.uniform(-PI,PI))
        y+=noise(t,[680,3000],kind='bandpass')*.008
    elif kind=='cello':
        for h in range(1,min(39,int(7000/f))):
            a=(.55+.88*peak(h,245,95)+1.1*peak(h,455,116)+.43*peak(h,855,123)+.42*peak(h,1940,340)+.49*peak(h,2980,380))
            a*=h**-1.19*(1 if h%2 else .88)*np.exp(-max(0,f*h-2500)/3800)
            y+=np.sin(h*phase+R.uniform(-PI,PI))*a*R.uniform(.76,1.08)
        y+=noise(t,[580,4100],kind='bandpass')*.018*(1+.33*lf)
    elif kind=='reed':
        y=np.sin(phase)+.114*np.sin(phase*2+.41)+.061*np.sin(phase*3+.66)+.022*np.sin(phase*4)
        y+=.037*noise(t,[1100,4600],kind='bandpass')*(.83+.88*np.exp(-t*6))
    y/=np.sqrt(np.mean(y*y)+.0001)
    put(at,y*amp,v,p)

def key(at,m,v,p=0,bell=False):
    f=hz(m)
    length=4.8*(390/f)**.3 if not bell else 6.1
    t=time(length)
    y=np.zeros_like(t)
    for i,(r,a) in enumerate([(1,1),(2,.52),(3,.22),(4,.11),(5,.070),(6,.052),(7,.029),(9,.014),(13,.007)]):
        if f*r>=13500:break
        if bell and i>0:r*=([1,1.003,1.18,1.45,1.36,1.49,1.28,1.41,1.66][i])
        b=.000053 if not bell else .000214
        q=f*r*np.sqrt(1+b*r*r)
        decay=np.exp(-t*(1.31+.226*i+.17*i*i)*(f/440)**.36*(.58 if bell else 1))
        y+=a*decay*(np.sin(2*PI*q*t)+.52*np.sin(2*PI*(q*1.00085)*t+.17))
    y+=.032*noise(t,[330,2440],kind='bandpass')*np.exp(-t*32)
    y*=soft(t/(.011 if bell else .006))*soft((length-t)/.32)
    put(at+R.normal()*.013,y,v,p)

def drum(at,vol):
    t=time(2.53)
    y=np.sin(PI*2*(47*t-2.2*np.exp(-13*t)))*np.exp(-t*3.5)
    y+=.36*np.sin(PI*2*78*t)*np.exp(-t*4.5)
    y+=.27*noise(t,[112,580],kind='bandpass')*np.exp(-t*15)
    y+=.13*noise(t,[180,2140],kind='bandpass')*np.exp(-t*33)
    put(at,y*soft(t/.012)*soft((2.5-t)/.22),vol,-.12)

def reverb(y,amount=.55):
    # A wide diffuse tail and a handful of early reflections, all circular.
    for chan in [0,1]:
        t=time(6.5)
        ir=noise(t,4300,3)*np.exp(-t*1.32)*soft((t-.026)/.13)
        ir=signal.sosfilt(signal.butter(2,127,'highpass',fs=SR,output='sos'),ir)
        ir/=np.sqrt(np.sum(ir**2))
        for j,ms in enumerate([37,63,99,148,201]):
            ir[round((ms+chan*11)*.001*SR)]+=.36/(j+1)
        a=y[:,chan]+.29*y[:,1-chan]
        wet=signal.fftconvolve(a,ir)
        wet[:len(wet)-SIZE]+=wet[SIZE:]
        y[:,chan]=.79*y[:,chan]+amount*wet[:SIZE]
def save(name,level,room,duration=None):
    reverb(A,room)
    A[:]=signal.sosfilt(signal.butter(2,36,'highpass',fs=SR,output='sos'),A,axis=0)
    # Measure only the exported audio. The non-looping finale is shorter
    # than the working buffer and would otherwise be boosted by the padding.
    wave=A if not duration else A[:int(duration*SR)]
    rms=np.sqrt(np.mean(wave*wave))
    wave[:]=np.tanh(wave*(level/rms))
    print(name,round(np.max(np.abs(wave)),3),round(20*np.log10(np.sqrt(np.mean(wave**2))),2),'dBFS',flush=True)
    Path('docs/media').mkdir(parents=True,exist_ok=True)
    Path('qa').mkdir(exist_ok=True)
    wavfile.write('qa/'+name+'.wav', SR, wave)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-codec:a','libmp3lame',
        '-b:a','112k','-metadata','title=Whalesong - '+name,'docs/media/'+name+'.mp3'],input=wave.tobytes(),check=True)
    A.fill(0)
# One harmonic field every two measures, D major with a borrowed C natural.
chords=[
    [38,45,52,54,57,62,64], [35,42,50,54,57,61,66],
    [31,43,50,54,59,62,69], [33,45,52,57,62,64,69],
    [35,42,50,54,57,62,66], [30,42,49,52,57,61,66],
    [31,43,50,54,57,59,62], [33,45,52,56,59,61,64],
    [40,47,50,54,55,59,66], [38,45,50,54,57,62,64],
    [36,43,48,52,55,59,62], [31,43,50,54,57,59,62],
    [35,42,50,54,57,62,66], [33,45,52,57,61,64,69],
    [31,43,50,54,59,62,69], [33,45,52,57,62,64,69]
]
def horizon():
    for i,ch in enumerate(chords):
        at=i*BAR*2
        swell=[.65,.82,.86,.87,.92,.78,.97,1,.81,.76,.89,1.08,1.05,1.1,.85,.73][i]
        for j,m in enumerate(ch[:6]):
            v=[.324,.168,.251,.21,.154,.096][j]*swell
            for k in range(3):
                pan=R.uniform(-.84,.84) if j else R.uniform(-.11,.11)
                voice(at-1.06+R.uniform(-.23,.3),m,2*BAR+1.31,v*.59,pan,'choir' if k>0 else 'cello',1.85,k)
        voice(at+2.3,ch[-1]+12,5.7,.051,.52,'choir',2.31)
        # Low, soft moving inner voice.
        voice(at+3.28,ch[2]-12,4.5,.078,-.35,'cello',1.56)
    save('horizon',.128,.50)
def tide():
    phrases=[
      [(0,69),(1.46,76),(1.99,78),(3.4,76),(4,74),(6.46,69)],
      [(.42,66),(1.45,69),(2.02,71),(4.97,66),(5.95,62)],
      [(0,62),(1.55,66),(2,69),(2.63,74),(4.45,76),(6.03,74)],
      [(.0,73),(1.49,69),(2.04,64),(3.96,62),(6.43,64)],
      [(.05,66),(1.6,71),(2.0,74),(4.59,73),(5,69),(6.46,66)],
      [(.52,64),(1.,66),(2.48,69),(4.04,73),(5.06,76),(6.54,73)],
      [(0,71),(1.42,69),(2.1,66),(3.,62),(5.04,59),(7.,62)],
      [(.5,64),(1.,68),(2.49,69),(4.04,71),(5.46,73),(6.02,76)],
      [(.0,79),(1.46,78),(2.,74),(4.47,71),(6.01,67)],
      [(.01,66),(1.48,69),(2.05,74),(3.59,76),(4.02,78),(6.0,76)],
      [(.5,72),(1.01,76),(2.46,79),(4.,83),(5.49,81),(6.,79)],
      [(0,78),(1.48,74),(2.,71),(4.,69),(6.49,66)],
      [(.0,69),(1.46,76),(2.01,78),(3.47,76),(4.,74),(5.54,69),(6.05,71)],
      [(0,73),(1.52,76),(2.,81),(4.,78),(5.03,76),(6.58,73)],
      [(.02,74),(1.46,71),(2.04,69),(3.5,67),(4.04,66),(5.55,62)],
      [(.05,64),(1.47,69),(2.,74),(4.,73),(5.,69)]
    ]
    bowed=[(54,52),(50,47),(50,54),(52,45),(47,54),(52,49),(50,47),(45,52),(55,59),(57,54),(52,55),(54,50),(54,50),(52,49),(47,50),(52,45)]
    for i,(ch,phrase) in enumerate(zip(chords,phrases)):
        base=i*BAR*2
        for j,(beat,m) in enumerate(phrase):
            key(base+beat*BEAT+.27,m,.44*R.uniform(.64,1.11)*(1 if j%2==0 else .84),R.uniform(-.17,.34))
        for j,m in enumerate([ch[1],ch[2],ch[4]]):
            key(base+.092*j+.014,m,.16-j*.03,-.47)
        if i in (1,3,5,6,10,12,14):
            key(base+BAR*1.54,ch[-1]+12,.129,.64,True)
            key(base+BAR*1.74,ch[-2]+12,.071,-.62,True)
        if i>1:
            for j,m in enumerate(bowed[i]):
                voice(base-.53+BAR*j,m,BAR+.46,.136,-.29,'cello',.97)
    save('tide',.093,.72)
def flight():
    for i,ch in enumerate(chords):
        base=i*BAR*2
        for j,num in enumerate([1,3,4,5,6,4,3,5,2,4,6,4,5,4,3,4]):
            if (i+j)%7==1:continue
            key(base+j*BEAT*.5,ch[num]+(12 if num>2 else 0),(.19 if j%4==0 else .094)*R.uniform(.8,1.1),.55*np.sin(j*.92))
        for j in [0,3.5,4,6.5]:
            drum(base+j*BEAT,.42 if j%4==0 else .18)
        for j,m in enumerate([ch[4],ch[6],ch[5]]):
            for k in range(3):
                voice(base-.36+R.uniform(-.19,.19),m+(12 if j==0 else 0),BAR*2+.42,.044 if j else .067,R.uniform(-.85,.85),'cello',1.41,k)
        if i%2:
            for b,m in [(0,ch[5]),(2.85,ch[6]),(4.00,ch[4])]:
                voice(base+b*BEAT,m+12,2.65 if b==0 else 1.01 if b<4 else 3.45,.071,.13,'reed',.46)
    save('flight',.086,.54)
def sunrise():
    # A 22 s through-composed coda, tied to the third tower's awakening.
    phrases=[
      (0.24,[38,45,50,54,57,64,69],4.34,.54),
      (3.72,[35,42,50,54,57,62,66],3.92,.76),
      (6.72,[31,43,50,54,59,62,74],4.18,.97),
      (10.05,[33,45,52,57,62,64,69],3.33,.91),
      (12.26,[38,45,50,54,57,62,66],6.68,1.04)
    ]
    for idx,(at,ch,dyn,gain) in enumerate(phrases):
        for j,m in enumerate(ch):
            for k in range(3):
                v=[.266,.153,.164,.143,.138,.133,.094][j]
                voice(at+.07*j+R.uniform(-.16,.11),m,dyn,v*gain,R.uniform(-.56,.56),
                      'cello' if k!=1 else 'choir',1.34 if idx!=4 else .92,k)
        if idx>0:drum(at,.36 if idx!=4 else .62)
        for j,m in enumerate(ch[1:]):key(at+.21*j,m+12,.116+.019*j,.47*sin(j*.93))
    melody=[(1.54,69,1.67),(3.68,74,1.93),(5.28,76,1.42),(6.83,78,1.82),
            (8.55,79,1.61),(10.26,81,1.59),(11.62,76,.7),(12.34,74,4.63)]
    for at,m,d in melody:
        voice(at,m,d,.098,.17,'reed',.38)
        voice(at-.11,m-12,d+.19,.146,-.33,'cello',.56)
        key(at,m,.31,-.24)
    for j,m in enumerate([81,86,88,90,93,86]):
        key(13.07+j*.56,m,.119,.68*sin(j*.71),True)
    save('sunrise',.214,.69,22)
if __name__=='__main__':
    for track in [horizon,tide,flight,sunrise]:
        R=np.random.default_rng(9340) if track==sunrise else R
        if len(sys.argv)<2 or track.__name__ in sys.argv[1:]:track()
